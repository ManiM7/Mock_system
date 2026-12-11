// End-to-end tests of the HTTP API, against a fresh in-memory database.
// Run with: npm test
process.env.DB_FILE = ":memory:";
process.env.UI_DIST = "does-not-exist"; // test the API only, not the static UI

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../src/db");
const app = require("../src/app");
const { seedDemoData } = require("../src/seed");

let server;
let base;

before(async () => {
  db.open(":memory:");
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  db.close();
});

beforeEach(() => {
  db.get().exec("DELETE FROM mocks; DELETE FROM request_logs;");
});

async function call(method, path, body, headers = {}) {
  const init = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    if (typeof body !== "string") init.headers["content-type"] = "application/json";
  }
  const res = await fetch(base + path, init);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, headers: res.headers, text, json };
}

const sample = (over = {}) => ({
  name: "List users",
  method: "GET",
  path: "/api/users",
  status_code: 200,
  headers: [{ name: "Content-Type", value: "application/json" }],
  body: '[{"id":1}]',
  delay_ms: 0,
  enabled: true,
  ...over,
});

// ---------- health / unknown ----------

test("GET /health answers ok", async () => {
  const r = await call("GET", "/health");
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { status: "ok" });
});

test("unknown URL gives 404 JSON", async () => {
  const r = await call("GET", "/nope");
  assert.equal(r.status, 404);
  assert.equal(r.json.error, "Not found");
});

test("invalid JSON body gives 400", async () => {
  const r = await call("POST", "/api/mocks", "{bad", { "content-type": "application/json" });
  assert.equal(r.status, 400);
});

// ---------- mocks CRUD ----------

test("create, read, list, update and delete a mock", async () => {
  const created = await call("POST", "/api/mocks", sample());
  assert.equal(created.status, 201);
  const mock = created.json;
  assert.match(mock.id, /^[0-9a-f-]{36}$/);
  assert.equal(mock.enabled, true);
  assert.deepEqual(mock.headers, [{ name: "Content-Type", value: "application/json" }]);
  assert.ok(!Number.isNaN(Date.parse(mock.created_at)));
  assert.equal(mock.created_at, mock.updated_at);

  const one = await call("GET", `/api/mocks/${mock.id}`);
  assert.equal(one.status, 200);
  assert.deepEqual(one.json, mock);

  const list = await call("GET", "/api/mocks");
  assert.equal(list.json.length, 1);

  const updated = await call("PUT", `/api/mocks/${mock.id}`, sample({ status_code: 201, enabled: false }));
  assert.equal(updated.status, 200);
  assert.equal(updated.json.status_code, 201);
  assert.equal(updated.json.enabled, false);
  assert.equal(updated.json.created_at, mock.created_at);

  const del = await call("DELETE", `/api/mocks/${mock.id}`);
  assert.equal(del.status, 204);
  assert.equal((await call("GET", `/api/mocks/${mock.id}`)).status, 404);
  assert.equal((await call("DELETE", `/api/mocks/${mock.id}`)).status, 404);
});

test("list is newest first", async () => {
  await call("POST", "/api/mocks", sample({ path: "/a" }));
  await call("POST", "/api/mocks", sample({ path: "/b" }));
  await call("POST", "/api/mocks", sample({ path: "/c" }));
  const list = await call("GET", "/api/mocks");
  assert.deepEqual(
    list.json.map((m) => m.path),
    ["/c", "/b", "/a"],
  );
});

test("defaults: name, path cleanup, headers/body/delay/enabled", async () => {
  const r = await call("POST", "/api/mocks", { method: "POST", path: "api//orders/", status_code: 202 });
  assert.equal(r.status, 201);
  assert.equal(r.json.path, "/api/orders");
  assert.equal(r.json.name, "POST /api/orders");
  assert.deepEqual(r.json.headers, []);
  assert.equal(r.json.body, "");
  assert.equal(r.json.delay_ms, 0);
  assert.equal(r.json.enabled, true);
});

test("validation errors give 400", async () => {
  for (const bad of [
    sample({ method: "TRACE" }),
    sample({ path: "" }),
    sample({ path: "/a b" }),
    sample({ path: "/a?x=1" }),
    sample({ status_code: 100 }),
    sample({ status_code: 600 }),
    sample({ delay_ms: -1 }),
    sample({ delay_ms: 60001 }),
    sample({ headers: [{ name: "bad name", value: "x" }] }),
  ]) {
    const r = await call("POST", "/api/mocks", bad);
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.ok(r.json.error);
  }
});

test("duplicate method + path gives 409 on create and on update", async () => {
  await call("POST", "/api/mocks", sample());
  const dup = await call("POST", "/api/mocks", sample({ path: "/api/users/" }));
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error, "A mock for GET /api/users already exists");

  // Same path but another method is allowed.
  const post = await call("POST", "/api/mocks", sample({ method: "POST" }));
  assert.equal(post.status, 201);

  const conflict = await call("PUT", `/api/mocks/${post.json.id}`, sample());
  assert.equal(conflict.status, 409);
});

test("updating a missing mock gives 404", async () => {
  const r = await call("PUT", "/api/mocks/unknown-id", sample());
  assert.equal(r.status, 404);
});

// ---------- mock runner ----------

test("calls a mock: status, headers, body; and records history", async () => {
  await call("POST", "/api/mocks", sample({ headers: [{ name: "X-Test", value: "yes" }] }));
  const r = await call("GET", "/mock/api/users/?page=2", undefined, { "x-client": "t" });
  assert.equal(r.status, 200);
  assert.equal(r.text, '[{"id":1}]');
  assert.equal(r.headers.get("x-test"), "yes");
  assert.match(r.headers.get("content-type"), /application\/json/); // guessed from the body

  const history = await call("GET", "/api/history");
  assert.equal(history.json.length, 1);
  const entry = history.json[0];
  assert.equal(entry.path, "/api/users");
  assert.deepEqual(entry.query, [{ name: "page", value: "2" }]);
  assert.equal(entry.is_replay, false);
  assert.equal(entry.headers, undefined, "list leaves out headers");
  assert.equal(entry.response_body, undefined, "list leaves out bodies");

  const detail = await call("GET", `/api/history/${entry.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.json.response_body, '[{"id":1}]');
  assert.ok(detail.json.headers.some((h) => h.name === "x-client" && h.value === "t"));
});

test("plain text body gets a text Content-Type; request body is recorded", async () => {
  await call("POST", "/api/mocks", sample({ method: "POST", path: "/echo", headers: [], body: "hello" }));
  const r = await call("POST", "/mock/echo", "some <xml/>", { "content-type": "application/xml" });
  assert.equal(r.text, "hello");
  assert.match(r.headers.get("content-type"), /text\/plain/);
  const [entry] = (await call("GET", "/api/history")).json;
  assert.equal((await call("GET", `/api/history/${entry.id}`)).json.body, "some <xml/>");
});

test("no mock gives 404, disabled mock gives 503, both recorded", async () => {
  await call("POST", "/api/mocks", sample({ path: "/off", enabled: false }));
  const missing = await call("GET", "/mock/missing");
  assert.equal(missing.status, 404);
  assert.match(missing.json.error, /No mock found for GET \/missing/);

  const off = await call("GET", "/mock/off");
  assert.equal(off.status, 503);

  const history = (await call("GET", "/api/history")).json;
  assert.equal(history.length, 2);
  assert.equal(history.find((h) => h.status_code === 404).mock_id, null);
});

test("/mock root path works", async () => {
  await call("POST", "/api/mocks", sample({ path: "/" }));
  assert.equal((await call("GET", "/mock")).status, 200);
});

test("delay is applied and measured", async () => {
  await call("POST", "/api/mocks", sample({ delay_ms: 150 }));
  const t = Date.now();
  await call("GET", "/mock/api/users");
  assert.ok(Date.now() - t >= 140);
  const [entry] = (await call("GET", "/api/history")).json;
  assert.ok(entry.duration_ms >= 140);
});

// ---------- history ----------

test("replay creates a new linked entry", async () => {
  await call("POST", "/api/mocks", sample());
  await call("GET", "/mock/api/users?x=1");
  const [original] = (await call("GET", "/api/history")).json;

  const replay = await call("POST", `/api/history/${original.id}/replay`);
  assert.equal(replay.status, 201);
  assert.equal(replay.json.is_replay, true);
  assert.equal(replay.json.replay_of, original.id);
  assert.deepEqual(replay.json.query, [{ name: "x", value: "1" }]);
  assert.notEqual(replay.json.id, original.id);

  const history = (await call("GET", "/api/history")).json;
  assert.equal(history.length, 2);
  assert.equal(history[0].id, replay.json.id, "newest first");
});

test("replay of a missing entry gives 404", async () => {
  assert.equal((await call("POST", "/api/history/nope/replay")).status, 404);
  assert.equal((await call("GET", "/api/history/nope")).status, 404);
});

test("clear history returns the number deleted", async () => {
  await call("GET", "/mock/a");
  await call("GET", "/mock/b");
  const r = await call("DELETE", "/api/history");
  assert.deepEqual(r.json, { deleted: 2 });
  assert.equal((await call("GET", "/api/history")).json.length, 0);
});

test("history list is limited to 200 entries", async () => {
  for (let i = 0; i < 205; i++) {
    require("../src/models/requestLog").create({
      method: "GET",
      path: `/${i}`,
      status_code: 404,
      duration_ms: 0,
    });
  }
  assert.equal((await call("GET", "/api/history")).json.length, 200);
});

// ---------- seed ----------

test("demo data is added once, only into an empty database", async () => {
  seedDemoData();
  const first = (await call("GET", "/api/mocks")).json.length;
  assert.equal(first, 4);
  seedDemoData();
  assert.equal((await call("GET", "/api/mocks")).json.length, 4);
});
