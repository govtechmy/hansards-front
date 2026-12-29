const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function load(file, mocks = {}, globals = {}) {
  const testModule = { exports: {} };
  const code = ts.transpileModule(
    readFileSync(resolve(__dirname, "..", file), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }
  ).outputText;
  runInNewContext(code, {
    module: testModule,
    exports: testModule.exports,
    console,
    require: name => (name in mocks ? mocks[name] : require(name)),
    ...globals,
  });
  return testModule.exports;
}

const sitting = (date, filename = `mms_${date}`) => ({
  sitting_id: 1,
  date,
  filename,
  is_final: true,
});

// Objek dari konteks vm berlainan prototaip, jadi bandingkan melalui JSON
const plain = value => JSON.parse(JSON.stringify(value ?? null));

const mms = load("lib/mms.ts");

test("MMS terms come from the takwim and are not capped at 13 to 15", () => {
  const takwim = [
    { term: 15, sessions: [] },
    { term: 16, sessions: [] },
    { term: 9, sessions: [] },
    { term: 15, sessions: [] },
  ];
  assert.deepEqual(plain(mms.getMmsTerms(takwim)), ["9", "15", "16"]);
});

test("MMS terms ignore missing or malformed takwim data", () => {
  assert.deepEqual(plain(mms.getMmsTerms(undefined)), []);
  assert.deepEqual(plain(mms.getMmsTerms(null)), []);
  assert.deepEqual(plain(mms.getMmsTerms({ error: "x" })), []);
  assert.deepEqual(
    plain(
      mms.getMmsTerms([null, {}, { term: "abc" }, { term: 0 }, { term: -1 }])
    ),
    []
  );
});

test("sitting dates must be real YYYY-MM-DD calendar dates", () => {
  assert.equal(mms.isValidSittingDate("2026-09-29"), true);
  assert.equal(mms.isValidSittingDate("2024-02-29"), true);
  for (const bad of [
    "2026-02-30",
    "2025-02-29",
    "26-09-29",
    "2026-9-29",
    "2026-09-29T00:00:00Z",
    "abcd-09-29",
    "",
    null,
    undefined,
    20260929,
  ])
    assert.equal(mms.isValidSittingDate(bad), false, String(bad));
});

test("invalid sittings are dropped and valid ones stay sorted and unique", () => {
  const list = [
    sitting("2026-09-29"),
    sitting("not-a-date"),
    sitting("2026-02-30"),
    { sitting_id: 2, date: "2026-01-05", filename: "" },
    null,
    "oops",
    sitting("2026-01-05"),
    sitting("2026-01-05", "mms_dup"),
  ];
  const clean = mms.cleanSittings(list);
  assert.deepEqual(plain(clean.map(s => s.date)), ["2026-01-05", "2026-09-29"]);
  assert.equal(clean[0].filename, "mms_2026-01-05");
  assert.deepEqual(plain(mms.cleanSittings(undefined)), []);
  assert.deepEqual(plain(mms.cleanSittings({})), []);
});

test("catalogue skips sessions and terms without valid sittings and never yields NaN", () => {
  const archive = {
    14: {
      start_date: null,
      end_date: null,
      1: { start_date: null, end_date: null, sitting_list: [] },
      2: { start_date: null, end_date: null },
      3: null,
    },
    15: {
      start_date: null,
      end_date: null,
      1: {
        start_date: null,
        end_date: null,
        sitting_list: [sitting("2022-12-19"), sitting("bad")],
      },
      2: {
        start_date: null,
        end_date: null,
        sitting_list: [sitting("2023-12-19"), sitting("2024-01-02")],
      },
    },
    16: null,
    abc: { 1: { sitting_list: [sitting("2030-01-01")] } },
  };
  const result = mms.buildMmsCatalogue(archive);
  assert.deepEqual(plain(result.map(t => t.id)), ["15"]);
  assert.deepEqual(plain(result[0].penggal.map(p => p.id)), ["2", "1"]);
  assert.equal(result[0].yearRange, " (2022 - 2024)");
  assert.equal(result[0].penggal[0].yearRange, " (2023 - 2024)");
  assert.equal(result[0].penggal[1].yearRange, " (2022)");
  assert.ok(!JSON.stringify(result).includes("NaN"));
});

test("catalogue handles empty or missing archives", () => {
  assert.deepEqual(plain(mms.buildMmsCatalogue({})), []);
  assert.deepEqual(plain(mms.buildMmsCatalogue(undefined)), []);
  assert.deepEqual(plain(mms.buildMmsCatalogue(null)), []);
});

test("catalogue orders terms newest first", () => {
  const term = d => ({ 1: { sitting_list: [sitting(d)] } });
  const result = mms.buildMmsCatalogue({
    9: term("1990-01-01"),
    15: term("2022-12-19"),
    10: term("1995-01-01"),
  });
  assert.deepEqual(plain(result.map(t => t.id)), ["15", "10", "9"]);
});

const downloads = load(
  "lib/downloads.ts",
  {
    "src/config/app.config": { appConfig: { downloadUrl: "https://dl.test" } },
  },
  { window: { open: () => {} } }
);

test("MMS download path uses the house, not the filename prefix", () => {
  const house = "majlis-mengangkat-sumpah";
  assert.equal(
    downloads.buildDownloadPath("mms_2026-09-29", "pdf", house),
    "https://dl.test/majlismengangkatsumpah/mms_2026-09-29.pdf"
  );
  assert.equal(
    downloads.buildDownloadPath("mms_2026-09-29", "csv", house),
    "https://dl.test/majlismengangkatsumpah/mms_2026-09-29.csv"
  );
  // nama fail bukan mms tetap masuk folder MMS bila house diberi
  assert.equal(
    downloads.buildDownloadPath("sumpah-2026-09-29", "pdf", house),
    "https://dl.test/majlismengangkatsumpah/sumpah-2026-09-29.pdf"
  );
});

test("other houses still resolve from the filename", () => {
  assert.equal(
    downloads.buildDownloadPath("dr_2024-11-05", "pdf"),
    "https://dl.test/dewanrakyat/dr_2024-11-05.pdf"
  );
  assert.equal(
    downloads.buildDownloadPath("kk_2024-11-05", "csv"),
    "https://dl.test/kamarkhas/kk_2024-11-05.csv"
  );
  assert.equal(
    downloads.buildDownloadPath("dn_2024-11-05", "pdf"),
    "https://dl.test/dewannegara/dn_2024-11-05.pdf"
  );
  // tanpa house, awalan mms tidak lagi dianggap MMS
  assert.equal(downloads.getHansardPrefix("mms_2026-09-29"), "dewannegara");
});

test("download link opens the MMS path", () => {
  const opened = [];
  const { generateDownloadLink } = load(
    "lib/downloads.ts",
    {
      "src/config/app.config": {
        appConfig: { downloadUrl: "https://dl.test" },
      },
    },
    { window: { open: url => opened.push(url) } }
  );
  generateDownloadLink("mms_2026-09-29", "pdf", "majlis-mengangkat-sumpah");
  assert.deepEqual(plain(opened), [
    "https://dl.test/majlismengangkatsumpah/mms_2026-09-29.pdf",
  ]);
});

const { buildCatalogueLinks } = load("lib/catalogue-links.ts");

test("meeting link is only built when the cycle has a meeting", () => {
  const mmsLinks = buildCatalogueLinks("/katalog/majlis-mengangkat-sumpah", {
    term: 15,
    session: 2,
    meeting: null,
  });
  assert.equal(mmsLinks.mesyuarat_link, null);
  assert.equal(
    mmsLinks.penggal_link,
    "/katalog/majlis-mengangkat-sumpah#parlimen-15-penggal-2"
  );

  const dr = buildCatalogueLinks("/katalog/dewan-rakyat", {
    term: 15,
    session: 2,
    meeting: 3,
  });
  assert.equal(dr.parlimen_link, "/katalog/dewan-rakyat#parlimen-15");
  assert.equal(
    dr.mesyuarat_link,
    "/katalog/dewan-rakyat#parlimen-15-penggal-2-mesyuarat-3"
  );
  // mesyuarat 0 ("Khas") ialah nilai sah
  assert.equal(
    buildCatalogueLinks("/katalog/dewan-rakyat", {
      term: 15,
      session: 1,
      meeting: 0,
    }).mesyuarat_link,
    "/katalog/dewan-rakyat#parlimen-15-penggal-1-mesyuarat-0"
  );
});

test("terms outside 13 to 15, such as 12 and 16, are kept", () => {
  assert.deepEqual(
    plain(mms.getMmsTerms([{ term: 16 }, { term: 12 }, { term: 14 }])),
    ["12", "14", "16"]
  );
});

const fakeGet =
  (takwim, catalogues, calls = []) =>
  async (route, params) => {
    calls.push({ route, params });
    if (route === "api/sitting/list") {
      if (takwim instanceof Error) throw takwim;
      return { data: takwim };
    }
    const c = catalogues[params.term];
    if (c instanceof Error) throw c;
    return { data: c };
  };

const node = date => ({ 1: { sitting_list: [sitting(date)] } });

test("archive fetches one catalogue per term from the takwim, including 12 and 16", async () => {
  const calls = [];
  const get = fakeGet(
    [{ term: 12 }, { term: 16 }, { term: 15 }],
    {
      12: { catalogue_list: { 12: node("2008-05-01") } },
      15: { catalogue_list: { 15: node("2022-12-19") } },
      16: { catalogue_list: { 16: node("2027-01-04") } },
    },
    calls
  );
  const archive = await mms.loadMmsArchive(get);
  assert.deepEqual(Object.keys(archive).sort(), ["12", "15", "16"]);
  assert.deepEqual(
    plain(calls.filter(c => c.route === "api/catalogue/").map(c => c.params)),
    [
      { house: "majlis-mengangkat-sumpah", term: "12" },
      { house: "majlis-mengangkat-sumpah", term: "15" },
      { house: "majlis-mengangkat-sumpah", term: "16" },
    ]
  );
  assert.deepEqual(plain(calls[0]), {
    route: "api/sitting/list",
    params: { house: "majlis-mengangkat-sumpah" },
  });
  assert.deepEqual(plain(mms.buildMmsCatalogue(archive).map(t => t.id)), [
    "16",
    "15",
    "12",
  ]);
});

test("empty takwim gives an empty archive without catalogue calls", async () => {
  for (const takwim of [[], null, undefined, {}]) {
    const calls = [];
    const archive = await mms.loadMmsArchive(fakeGet(takwim, {}, calls));
    assert.deepEqual(plain(archive), {});
    assert.equal(calls.length, 1);
  }
});

test("a term whose catalogue is empty is left out", async () => {
  const archive = await mms.loadMmsArchive(
    fakeGet([{ term: 15 }, { term: 16 }], {
      15: { catalogue_list: { 15: node("2022-12-19") } },
      16: { catalogue_list: {} },
    })
  );
  assert.deepEqual(Object.keys(archive), ["15"]);
});

test("API failures are rethrown so ISR keeps the last good page", async () => {
  await assert.rejects(
    mms.loadMmsArchive(fakeGet(new Error("takwim down"), {})),
    /takwim down/
  );
  await assert.rejects(
    mms.loadMmsArchive(
      fakeGet([{ term: 15 }, { term: 16 }], {
        15: { catalogue_list: { 15: node("2022-12-19") } },
        16: new Error("catalogue 500"),
      })
    ),
    /catalogue 500/
  );
});

test("keyword search has an MMS tab in Figma order without changing cari-mp", () => {
  const options = load("dashboards/home/filter-options.tsx");

  assert.deepEqual(plain(options.KEYWORD_DEWANS), [
    "semua",
    "dewan-negara",
    "majlis-mengangkat-sumpah",
    "dewan-rakyat",
    "kamar-khas",
  ]);

  // /cari-mp continues to use the existing three-house list. MMS in this
  // feature is deliberately limited to Carian Kata Kunci.
  assert.deepEqual(plain(options.DEWANS), [
    "semua",
    "dewan-negara",
    "dewan-rakyat",
    "kamar-khas",
  ]);
  assert.equal(
    options.keywordDewanTranslationKey("majlis-mengangkat-sumpah"),
    "majlis_mengangkat_sumpah_penuh"
  );
  assert.equal(
    options.keywordDewanTranslationKey("majlis-mengangkat-sumpah", "short"),
    "majlis_mengangkat_sumpah_carian"
  );

  const keywordFilter = readFileSync(
    resolve(__dirname, "../dashboards/home/keyword/keyword-filter.tsx"),
    "utf8"
  );
  const mpFilter = readFileSync(
    resolve(__dirname, "../dashboards/home/mp/mp-filter.tsx"),
    "utf8"
  );

  assert.match(keywordFilter, /KEYWORD_DEWANS\.map/);
  assert.match(keywordFilter, /keywordDewanTranslationKey\(key, "short"\)/);
  assert.match(keywordFilter, /w-fit max-w-full overflow-x-auto/);
  assert.match(keywordFilter, /TabsList className="w-max flex-nowrap"/);
  assert.match(mpFilter, /DEWANS\.map/);
  assert.doesNotMatch(mpFilter, /KEYWORD_DEWANS/);
});
