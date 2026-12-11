const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");
const { Remarkable } = require("remarkable");
const RemarkableReactRenderer =
  require("remarkable-react").default || require("remarkable-react");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const read = file => readFileSync(resolve(__dirname, "..", file), "utf8");

function load(file, mocks = {}) {
  const testModule = { exports: {} };
  const code = ts.transpileModule(read(file), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
  runInNewContext(code, {
    React,
    module: testModule,
    exports: testModule.exports,
    require: name => (name in mocks ? mocks[name] : require(name)),
  });
  return testModule.exports;
}

const annotationHelpers = load("data-catalogue/hansard/search/highlight.tsx", {
  react: React,
  "./context": { SearchContext: {}, SearchEventContext: {} },
  "./match-text": { getMatchText: () => "" },
  "@lib/helpers": { cn: (...classes) => classes.filter(Boolean).join(" ") },
});

test("annotation renderer preserves the original ordered-list start number", () => {
  const source = read("data-catalogue/hansard/search/highlight.tsx");

  // The application renderer must map Remarkable's `order` token to the
  // standard HTML attribute. `order: true` would create <ol order="4">,
  // which browsers do not use to number an ordered list.
  assert.match(source, /remarkableProps:\s*\{\s*order:\s*["']start["']/);

  const markdown = "4. Senator A\n\n5. Senator B\n\n6. Senator C";
  const renderer = new Remarkable();
  renderer.renderer = new RemarkableReactRenderer({
    remarkableProps: { order: "start" },
  });
  const html = renderToStaticMarkup(
    React.createElement("div", null, renderer.render(markdown))
  );

  assert.match(html, /<ol start="4">/);
  assert.doesNotMatch(html, /<ol order="4">/);
});

test("annotation lists use PDF-like hanging-number alignment", () => {
  const source = read("styles/bubble.css");

  // Keep this scoped to annotations (`div.a`), not speech bubbles (`div.s`).
  assert.match(source, /div\.a\s*\{[\s\S]*?list-outside/);
  assert.match(source, /div\.a\s*\{[\s\S]*?ps-8/);
  assert.match(source, /div\.a\s*\{[\s\S]*?text-left/);
  assert.match(source, /div\.a\s*\{[\s\S]*?w-fit/);
  assert.match(source, /div\.a\s*\{[\s\S]*?mx-auto/);
});

test("Roman-style annotation lists become real list items without altering prose", () => {
  const { isManualRomanList, normaliseManualRomanList } = annotationHelpers;

  const romanWithLines =
    "(i) Akta Bank Negara Malaysia (Pindaan) 2003;\n\n" +
    "(ii) Akta Bank Islam (Pindaan) 2003;\n\n" +
    "(iii) Akta Takaful (Pindaan) 2003;";
  // Bentuk yang dilihat pada DR 2004: extractor telah meratakan item ke satu
  // perenggan. Pemisah `; (ii)` masih cukup untuk mengenalinya dengan selamat.
  const romanInline =
    "(i) Akta Bank Negara Malaysia (Pindaan) 2003; " +
    "(ii) Akta Bank Islam (Pindaan) 2003; " +
    "(iii) Akta Takaful (Pindaan) 2003;";
  const prose =
    "Peraturan 4(1) merujuk kepada perenggan (i) dan (ii), " +
    "tetapi ini bukan senarai.";

  assert.equal(isManualRomanList(romanWithLines), true);
  assert.equal(isManualRomanList(romanInline), true);
  assert.equal(isManualRomanList(prose), false);

  for (const roman of [romanWithLines, romanInline]) {
    const normalised = normaliseManualRomanList(roman);
    assert.match(normalised, /^1\. Akta Bank Negara/m);
    assert.match(normalised, /\n2\. Akta Bank Islam/m);
    assert.match(normalised, /\n3\. Akta Takaful/m);
    assert.match(normalised, /2003;$/m);

    const renderer = new Remarkable();
    renderer.renderer = new RemarkableReactRenderer({
      remarkableProps: { order: "start" },
    });
    const html = renderToStaticMarkup(
      React.createElement("div", null, renderer.render(normalised))
    );

    // Each source item becomes its own <li>. CSS changes the marker from
    // decimal to lower-roman, which gives every `(i)`, `(ii)` the same column.
    assert.match(html, /<ol start="1">/);
    assert.equal((html.match(/<li>/g) || []).length, 3);
    assert.doesNotMatch(html, /<br\/>/);
  }
});

test("manual Roman annotation lists are scoped and styled like the PDF", () => {
  const hansard = read("data-catalogue/hansard/hansard.tsx");
  const css = read("styles/bubble.css");

  assert.match(hansard, /isManualRomanList\(speech\)/);
  assert.match(hansard, /normaliseManualRomanList\(speech\)/);
  assert.match(hansard, /isManualList && "manual-list"/);

  // Only the manual-list modifier is made plain, left-aligned and compact.
  // Ordinary annotations retain their existing centred, italic appearance.
  assert.match(css, /div\.a\.manual-list[\s\S]*?not-italic/);
  assert.match(css, /div\.a\.manual-list[\s\S]*?text-left/);
  assert.match(css, /div\.a\.manual-list[\s\S]*?leading-5/);
  assert.match(
    css,
    /div\.a\.manual-list ol,\s*div\.s \.manual-list ol[\s\S]*?lower-roman/
  );
  assert.match(
    css,
    /div\.a\.manual-list p,\s*div\.s \.manual-list p[\s\S]*?@apply inline/
  );
});
