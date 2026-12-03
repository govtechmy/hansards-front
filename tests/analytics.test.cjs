const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

const code = ts.transpileModule(
  readFileSync(resolve(__dirname, "../pages/api/count.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } }
).outputText;

async function request(method, env, api = {}, query = {}) {
  const module = { exports: {} };
  const warnings = [];
  runInNewContext(code, {
    module,
    exports: module.exports,
    process: { env },
    console: { warn: (...args) => warnings.push(args) },
    require: name => {
      assert.equal(name, "@lib/api");
      return api;
    },
  });
  const response = {
    headers: {},
    status(status) {
      this.statusCode = status;
      return this;
    },
    json(body) {
      this.body = JSON.parse(JSON.stringify(body));
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = Array.from(value);
    },
    end() {
      return this;
    },
  };
  await module.exports.default(
    { method, query, body: { hansard_id: "test" } },
    response
  );
  return { ...response, warnings };
}

const readEnv = { GET_COUNTS: "counts", GET_TOKEN: "read-secret" };

test("counts use the read token and do not need a write token", async () => {
  const response = await request(
    "GET",
    readEnv,
    {
      get: async (route, params, base, config) => {
        assert.equal(route, "/pipes/counts.json");
        assert.equal(params.id, "/hansard/majlis-mengangkat-sumpah/2026-09-29");
        assert.equal(params.token, undefined);
        assert.equal(base, "https://api.us-east.tinybird.co/v0/");
        assert.equal(config.headers.Authorization, "Bearer read-secret");
        assert.ok(config.timeout > 0 && config.timeout < 5000);
        return {
          data: {
            data: [
              { type: "views", counts: 12 },
              { type: "download", counts: 2 },
            ],
          },
        };
      },
    },
    { id: "/hansard/majlis-mengangkat-sumpah/2026-09-29" }
  );
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { views: 12, download: 2 });
});

test("missing read configuration leaves counts unavailable without calling Tinybird", async () => {
  for (const env of [{}, { GET_TOKEN: "read" }, { GET_COUNTS: "counts" }]) {
    const response = await request("GET", env, {
      get: () => assert.fail("Tinybird must not be called"),
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {});
  }
});

test("an auth failure, outage or timeout hides counts without inventing zeroes", async () => {
  for (const error of [
    { response: { status: 403 } },
    { response: { status: 500 } },
    { code: "ECONNABORTED" },
  ]) {
    const response = await request("GET", readEnv, {
      get: async () => {
        throw error;
      },
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {});
    assert.equal(response.warnings.length, 1);
  }
});

test("event writes still require the write token", async () => {
  const response = await request("POST", readEnv);
  assert.equal(response.statusCode, 400);
});

test("successful writes keep the existing event contract", async () => {
  const response = await request(
    "POST",
    { POST_TOKEN: "write-secret", POST_SHARE: "share_events" },
    {
      post: async (route, body, base, headers) => {
        assert.equal(route, "/events?name=share_events&wait=true");
        assert.equal(body.hansard_id, "test");
        assert.equal(headers.Authorization, "Bearer write-secret");
        return { data: { successful_rows: 1, quarantined_rows: 0 } };
      },
    },
    { event: "share" }
  );
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { successful_rows: 1, quarantined_rows: 0 });
});

test("failed writes report failure without exposing upstream credentials", async () => {
  const response = await request(
    "POST",
    { POST_TOKEN: "write-secret" },
    {
      post: async () => {
        throw { config: { headers: { Authorization: "Bearer write-secret" } } };
      },
    },
    { event: "download" }
  );
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, { message: "POST request failed" });
});

test("unsupported methods return 405 even when analytics is unconfigured", async () => {
  const response = await request("DELETE", {});
  assert.equal(response.statusCode, 405);
  assert.deepEqual(response.headers.Allow, ["GET", "POST"]);
});
