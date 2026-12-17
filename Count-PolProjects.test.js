const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const script = fs.readFileSync(`${__dirname}\\Count-PolProjects.js`, "utf8");
const origin = "https://emedny.sharepoint.com";

async function run(responses, pageOrigin = origin) {
  const requests = [];
  const logs = [];
  const errors = [];
  const context = {
    URL,
    window: { location: { origin: pageOrigin } },
    console: {
      log: message => logs.push(message),
      error: (...args) => errors.push(args)
    },
    fetch: async (url, options) => {
      requests.push({ url, options });
      const response = responses.shift();
      if (!response) throw new Error("Unexpected request");
      return response;
    }
  };
  await vm.runInNewContext(script, context);
  return { requests, logs, errors };
}

function page(data) {
  return { ok: true, json: async () => data };
}

test("counts all server-driven pages from the existing OData format", async () => {
  const result = await run([
    page({ value: [{ ProjectId: "A" }], "odata.nextLink": "?%24skiptoken=next" }),
    page({ value: [{ ProjectId: "B" }, { ProjectId: "C" }] })
  ]);
  assert.equal(result.requests.length, 2);
  assert.equal(result.requests[0].options.credentials, "same-origin");
  assert.match(result.requests[1].url, /\?%24skiptoken=next$/);
  assert.match(result.logs.at(-1), /Total projects visible to your account: 3 \(2 page\(s\)\)/);
  assert.equal(result.errors.length, 0);
});

test("accepts verbose OData pages and empty results", async () => {
  const result = await run([page({ d: { results: [] } })]);
  assert.match(result.logs.at(-1), /Total projects visible to your account: 0/);
  assert.equal(result.errors.length, 0);
});

test("rejects unsafe and repeated continuation links", async () => {
  for (const link of [
    "https://example.com/sites/pwa/_api/ProjectData/Projects",
    "https://emedny.sharepoint.com/sites/pwa/_api/ProjectData/Projects?%24format=json"
  ]) {
    const result = await run([page({ value: [], "odata.nextLink": link })]);
    assert.equal(result.requests.length, 1);
    assert.equal(result.errors.length, 1);
    assert.ok(!result.logs.some(message => message.startsWith("Total")));
  }
});

test("rejects duplicate IDs, malformed pages, and failed requests", async () => {
  for (const response of [
    page({ value: [{ ProjectId: "A" }, { ProjectId: "a" }] }),
    page({ value: [{}] }),
    page({ unexpected: [] }),
    { ok: false, status: 403 }
  ]) {
    const result = await run([response]);
    assert.equal(result.errors.length, 1);
    assert.ok(!result.logs.some(message => message.startsWith("Total")));
  }
});

test("does not make requests from another origin", async () => {
  const result = await run([], "https://example.com");
  assert.equal(result.requests.length, 0);
  assert.equal(result.errors.length, 1);
});
