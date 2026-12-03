const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = require("node:path").resolve(__dirname, "..");
const { test } = require("node:test");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const i18next = require("i18next");
let i18n;
const stub = ({ children }) => React.createElement("div", null, children);
const mocks = {
  "@components/index": { DateCard: stub, Section: stub },
  "@hooks/useTranslation": {
    useTranslation: () => ({ t: i18n.t.bind(i18n), i18n }),
  },
  "next/router": { useRouter: () => ({}) },
  "next/link": ({ href, children }) =>
    React.createElement("a", { href }, children),
  "@components/Paginator": stub,
  "@lib/utils": {},
  "@lib/bar-period": {},
  "@components/MydsSelectFix/MydsSelectFix": Object.fromEntries(
    [
      "Select",
      "SelectContent",
      "SelectItem",
      "SelectTrigger",
      "SelectValue",
    ].map(k => [k, stub])
  ),
  "@components/Tag": { Tag: stub },
};
function load(file) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(root + "/" + file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: name => {
      if (name in mocks) return mocks[name];
      if (name === "@dashboards/home/excerpts/excerpt-list-item")
        return load("dashboards/home/excerpts/excerpt-list-item.tsx");
      return require(name);
    },
  });
  return module.exports;
}
test("MMS and regular sittings render the correct labels and links in both layouts and languages", async () => {
  let checks = 0;
  for (const lng of ["ms-MY", "en-GB"]) {
    i18n = i18next.createInstance();
    await i18n.init({
      lng,
      defaultNS: "enum",
      resources: {
        [lng]: {
          enum: require("../public/locales/" + lng + "/enum.json"),
          home: require("../public/locales/" + lng + "/home.json"),
        },
      },
    });
    const Excerpts = load("dashboards/home/excerpts/index.tsx").default;
    for (const variant of ["default", "compact"]) {
      for (const meeting of [null, 0, 3]) {
        const sitting = {
          date: "2022-12-19",
          term: 15,
          session: 1,
          meeting,
          house: meeting === null ? 3 : 0,
          index: 1,
        };
        const excerpts =
          variant === "compact"
            ? [sitting]
            : [
                {
                  sitting,
                  index: 1,
                  speaker: "Speaker",
                  trimmed_speech: "test",
                },
              ];
        const html = renderToStaticMarkup(
          React.createElement(Excerpts, {
            count: 1,
            excerpts,
            variant,
            query: { q: "test", dewan: "semua" },
          })
        );
        const house =
          meeting === null ? "majlis-mengangkat-sumpah" : "dewan-rakyat";
        const links = Array.from(
          html.matchAll(/href="([^"]+)"/g),
          match => match[1]
        );
        assert.equal(links.length, variant === "compact" ? 1 : 2);
        for (const link of links)
          assert.ok(link.startsWith("hansard/" + house + "/2022-12-19?"), link);
        assert.ok(!html.includes("$t("), html);
        const meetingLabel = lng === "ms-MY" ? "Mesyuarat" : "Meeting";
        assert.equal(html.includes(meetingLabel), meeting !== null, html);
        if (meeting === 0)
          assert.ok(html.includes(lng === "ms-MY" ? "Khas" : "Special"), html);
        if (meeting === 3)
          assert.ok(html.includes(lng === "ms-MY" ? "Ketiga" : "Third"), html);
        if (meeting === null)
          assert.ok(html.includes(i18n.t("majlis-mengangkat-sumpah")), html);
        checks++;
      }
    }
  }
  assert.equal(checks, 12);
});
