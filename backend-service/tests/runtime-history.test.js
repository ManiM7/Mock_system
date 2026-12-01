// Ported from tests/test_runtime_and_history.py
const { api, useTestDatabase, mockPayload } = require("./helpers");

useTestDatabase();

const history = async (query = {}) => (await api().get("/api/history").query(query)).body;
const createMock = async (overrides) => (await api().post("/api/mocks").send(mockPayload(overrides))).body;

/** Collect the raw response bytes (to check that a body is really empty). */
const rawBytes = (req) =>
  req.buffer(true).parse((res, done) => {
    const chunks = [];
    res.on("data", (c) => chunks.push(c));
    res.on("end", () => done(null, Buffer.concat(chunks)));
  });

/** Number of body bytes received (HEAD responses skip the parser, leaving body = {}). */
const bodyLength = (r) => (Buffer.isBuffer(r.body) ? r.body.length : Object.keys(r.body ?? {}).length);

test("mock is served and logged", async () => {
  await createMock();

  const r = await api()
    .get("/mock/users/42?verbose=1&tag=a&tag=b")
    .set("X-Test", "yes")
    .set("X-Forwarded-For", "10.0.0.1"); // like a request arriving through the nginx proxy
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ id: 1 });
  expect(r.headers["content-type"]).toBe("application/json");
  expect(r.headers["x-mock-scenario"]).toBe("Success");
  const logId = r.headers["x-mock-log-id"];

  const page = await history();
  expect(page.total).toBe(1);
  const summary = page.items[0];
  expect(summary.id).toBe(logId);
  expect(summary.status_code).toBe(200);
  expect(summary.query_string).toBe("verbose=1&tag=a&tag=b");

  const detail = (await api().get(`/api/history/${logId}`)).body;
  expect(detail.outcome).toBe("matched");
  expect(detail.request.path_params).toEqual({ id: "42" });
  expect(detail.request.headers).toContainEqual({ name: "x-test", value: "yes" });
  expect(detail.response.body).toBe('{"id": 1}');
  expect(detail.client_ip).toBe("10.0.0.1");
  expect(detail.execution_time_ms).toBeGreaterThanOrEqual(0);
});

test("POST body is recorded", async () => {
  await createMock({
    method: "POST",
    path: "/orders",
    scenarios: [{ name: "Created", status_code: 201, body: "ok" }],
  });
  const r = await api().post("/mock/orders").send({ item: "book" });
  expect(r.status).toBe(201);
  expect(r.headers["content-type"]).toMatch(/^text\/plain/);
  const detail = (await api().get(`/api/history/${r.headers["x-mock-log-id"]}`)).body;
  expect(detail.request.body).toBe('{"item":"book"}');
  expect(detail.request.content_type).toBe("application/json");
});

test("binary body is stored as base64", async () => {
  await createMock({ method: "PUT", path: "/upload" });
  const r = await api()
    .put("/mock/upload")
    .send(Buffer.from([0xff, 0x00, 0xfe]));
  const detail = (await api().get(`/api/history/${r.headers["x-mock-log-id"]}`)).body;
  expect(detail.request.body_encoding).toBe("base64");
  expect(detail.request.body).toBe("/wD+");
});

test("unmatched and disabled", async () => {
  let r = await api().get("/mock/nothing/here");
  expect(r.status).toBe(404);
  expect(r.body.error).toContain("No mock configured");

  const mock = await createMock({ enabled: false });
  r = await api().get("/mock/users/1");
  expect(r.status).toBe(503);
  expect(r.headers["x-mock-id"]).toBe(mock.id);

  const outcomes = new Set((await history()).items.map((i) => i.outcome));
  expect(outcomes).toEqual(new Set(["no_match", "disabled"]));
});

test("static path beats param", async () => {
  await createMock();
  await createMock({ path: "/users/me", scenarios: [{ name: "Me", status_code: 200, body: "me" }] });
  expect((await api().get("/mock/users/me")).text).toBe("me");
  expect((await api().get("/mock/users/7")).body).toEqual({ id: 1 });
});

test("switching scenario changes response", async () => {
  const mock = await createMock();
  await api().patch(`/api/mocks/${mock.id}/active-scenario`).send({ scenario_id: "nf" });
  const r = await api().get("/mock/users/1");
  expect(r.status).toBe(404);
  expect(r.body).toEqual({ error: "nope" });
});

test("delay is applied", async () => {
  await createMock({ scenarios: [{ name: "Slow", status_code: 200, delay_ms: 300 }] });
  const start = performance.now();
  const r = await api().get("/mock/users/1");
  expect(performance.now() - start).toBeGreaterThanOrEqual(300);
  const detail = (await api().get(`/api/history/${r.headers["x-mock-log-id"]}`)).body;
  expect(detail.execution_time_ms).toBeGreaterThanOrEqual(300);
});

test("204 has no content, and HEAD has no body", async () => {
  await createMock({ method: "DELETE", scenarios: [{ name: "Gone", status_code: 204, body: "x" }] });
  let r = await rawBytes(api().delete("/mock/users/1"));
  expect(r.status).toBe(204);
  expect(bodyLength(r)).toBe(0);

  await createMock();
  r = await rawBytes(api().head("/mock/users/1"));
  expect(r.status).toBe(200);
  expect(bodyLength(r)).toBe(0);
});

test("replay creates a new linked entry", async () => {
  const mock = await createMock({ method: "POST" });
  let r = await api().post("/mock/users/5?x=1").set("X-Trace", "t1").send(Buffer.from("hello"));
  const originalId = r.headers["x-mock-log-id"];

  // Change the mock; the replay must reflect the current configuration.
  await api().patch(`/api/mocks/${mock.id}/active-scenario`).send({ scenario_id: "nf" });

  r = await api().post(`/api/history/${originalId}/replay`);
  expect(r.status).toBe(201);
  const replay = r.body;
  expect(replay.id).not.toBe(originalId);
  expect(replay.is_replay).toBe(true);
  expect(replay.replayed_from).toBe(originalId);
  expect(replay.response.status_code).toBe(404);
  expect(replay.request.body).toBe("hello");
  expect(replay.request.path_params).toEqual({ id: "5" });
  expect(replay.request.query_params).toEqual([{ name: "x", value: "1" }]);
  expect(replay.request.headers).toContainEqual({ name: "x-trace", value: "t1" });

  expect((await history()).total).toBe(2);
  expect((await history({ is_replay: true })).total).toBe(1);
});

test("history filters and delete", async () => {
  await createMock();
  await api().get("/mock/users/1");
  await api().get("/mock/missing");

  expect((await history({ status_class: 2 })).total).toBe(1);
  expect((await history({ status_code: 404 })).total).toBe(1);
  expect((await history({ search: "missing" })).total).toBe(1);
  expect((await history({ method: "POST" })).total).toBe(0);

  const paged = await history({ size: 1, page: 2 });
  expect(paged.items).toHaveLength(1);
  expect(paged.total).toBe(2);

  const firstId = paged.items[0].id;
  expect((await api().delete(`/api/history/${firstId}`)).status).toBe(204);
  expect((await api().get(`/api/history/${firstId}`)).status).toBe(404);

  const r = await api().delete("/api/history");
  expect(r.body).toEqual({ deleted: 1 });
  expect((await history()).total).toBe(0);
});

// ---- Extra checks for behaviour that the migration could have broken ----

test("OPTIONS mocks are served, even with an Origin header (CORS only handles real preflights)", async () => {
  await createMock({ method: "OPTIONS", scenarios: [{ name: "Opts", status_code: 200, body: "opts" }] });
  const r = await api().options("/mock/users/1").set("Origin", "http://localhost:5173");
  expect(r.status).toBe(200);
  expect(r.text).toBe("opts");
  expect(r.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
});

test("HEAD falls back to the GET mock", async () => {
  await createMock();
  const r = await api().head("/mock/users/1");
  expect(r.status).toBe(200);
  expect(r.headers["x-mock-scenario"]).toBe("Success");
});
