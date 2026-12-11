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

// Objek daripada konteks vm mempunyai prototaip berlainan.
const plain = value => JSON.parse(JSON.stringify(value));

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

test("contextual Roman parser preserves original values and accepts list structure", () => {
  const { parseManualRomanList } = annotationHelpers;

  const cases = [
    {
      name: "starts at i with line boundaries",
      text: "(i) Cadangan pertama.\n(ii) Cadangan kedua.\n(iii) Cadangan ketiga.",
      values: [1, 2, 3],
      markers: ["(i)", "(ii)", "(iii)"],
    },
    {
      name: "starts at iii with line boundaries",
      text: "(iii) Cadangan pertama.\n(iv) Cadangan kedua.",
      values: [3, 4],
      markers: ["(iii)", "(iv)"],
    },
    {
      name: "starts at iv with line boundaries",
      text: "(iv) Cadangan pertama.\n(v) Cadangan kedua.",
      values: [4, 5],
      markers: ["(iv)", "(v)"],
    },
    {
      name: "non-sequential values remain valid",
      text: "(ii) Item kedua.\n(v) Item kelima.",
      values: [2, 5],
      markers: ["(ii)", "(v)"],
    },
    {
      name: "flattened semicolon-separated extraction",
      text: "(iii) Akta A; (iv) Akta B; (v) Akta C;",
      values: [3, 4, 5],
      markers: ["(iii)", "(iv)", "(v)"],
    },
    {
      name: "more than two items including larger Roman values",
      text: "(xiii) Item tiga belas; (xiv) Item empat belas; (xviii) Item lapan belas;",
      values: [13, 14, 18],
      markers: ["(xiii)", "(xiv)", "(xviii)"],
    },
  ];

  for (const item of cases) {
    const list = parseManualRomanList(item.text);
    assert.ok(list, item.name);
    assert.deepEqual(
      plain(list.items.map(entry => entry.value)),
      item.values,
      item.name
    );
    assert.deepEqual(
      plain(list.items.map(entry => entry.marker)),
      item.markers,
      item.name
    );
  }
});

test("contextual Roman parser rejects prose, ambiguous structure and invalid numerals", () => {
  const { parseManualRomanList } = annotationHelpers;

  const negativeCases = [
    // Marker tidak pada awal senarai
    "Saya ingin merujuk kepada perkara (iii) yang telah dibangkitkan sebelum ini. Perkara (iv) juga perlu diberikan perhatian.",
    // Bermula dengan marker tetapi marker berikutnya sebahagian ayat, bukan item
    "(iii) Perkara itu dan (iv) perkara lain perlu diberikan perhatian.",
    // Marker kedua selepas ruang biasa, bukan newline atau semicolon
    "(i) Item pertama (ii) rujukan dalam ayat yang sama.",
    // Bentuk Roman tidak canonical
    "(iiii) Item tidak sah; (v) Item kedua.",
    "(ixv) Item tidak sah; (x) Item kedua.",
    // Hanya satu item bukan senarai
    "(iv) Satu rujukan sahaja.",
  ];

  for (const text of negativeCases) {
    assert.equal(parseManualRomanList(text), null, text);
  }
});

test("manual Roman lists render with explicit li values and PDF-like CSS", () => {
  const hansard = read("data-catalogue/hansard/hansard.tsx");
  const css = read("styles/bubble.css");

  assert.match(hansard, /parseManualRomanList\(speech\)/);
  assert.match(hansard, /<li value=\{item\.value\}>/);
  assert.match(
    hansard,
    /<ol className="manual-list" start=\{list\.items\[0\]\.value\}>/
  );

  // `li[value]` preserves non-sequential Roman numbers. The browser applies
  // lower-roman to the numeric value rather than the normalizer regenerating
  // values from array index.
  assert.match(css, /div\.a > ol\.manual-list,\s*div\.s ol\.manual-list/);
  assert.match(css, /list-style-type:\s*lower-roman/);
  assert.match(
    css,
    /div\.a > ol\.manual-list li > p,\s*div\.s ol\.manual-list li > p[\s\S]*?@apply inline/
  );
});
