const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const { test } = require("node:test");
const ts = require("typescript");

const code = ts.transpileModule(
  readFileSync(resolve(__dirname, "../lib/tinybird.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText;

function load(fetch) {
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    process: { env: { POST_VIEW: "view_events", POST_TOKEN: "token" } },
    fetch,
    console: { warn() {} },
    require: name => {
      if (name === "next/server")
        return {
          userAgent: () => ({
            ua: "test",
            browser: {},
            engine: {},
            os: {},
            device: {},
          }),
        };
      if (name === "./utils")
        return {
          capitalize: value => value,
          getDomainWithoutWWW: value => value,
        };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return module.exports.recordView;
}

const request = {
  nextUrl: { pathname: "/hansard/test/2026-01-01" },
  headers: { get: () => null },
};

test("recordView ignores Tinybird plain-text auth errors", async () => {
  const recordView = load(async () => ({
    ok: false,
    status: 401,
    text: async () => "Invalid token",
  }));

  assert.equal(await recordView(request), null);
});

test("recordView still returns successful JSON responses", async () => {
  const recordView = load(async () => ({
    ok: true,
    status: 200,
    text: async () => '{"successful_rows":1}',
  }));

  assert.equal((await recordView(request)).successful_rows, 1);
});

test("recordView ignores malformed success responses and network failures", async () => {
  const malformed = load(async () => ({
    ok: true,
    status: 200,
    text: async () => "Invalid token",
  }));
  assert.equal(await malformed(request), null);

  const unavailable = load(async () => {
    throw new Error("network unavailable");
  });
  assert.equal(await unavailable(request), null);
});
