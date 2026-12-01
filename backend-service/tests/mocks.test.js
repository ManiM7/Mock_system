// Ported from tests/test_mocks_api.py
const { api, useTestDatabase, mockPayload } = require("./helpers");

useTestDatabase();

test("CRUD lifecycle", async () => {
  let r = await api().post("/api/mocks").send(mockPayload());
  expect(r.status).toBe(201);
  const mock = r.body;
  expect(mock.active_scenario_id).toBe("ok");
  expect(mock.enabled).toBe(true);

  r = await api().get("/api/mocks");
  expect(r.body.map((m) => m.id)).toEqual([mock.id]);

  const updated = mockPayload({ name: "Renamed", path: "/people/:id" });
  r = await api().put(`/api/mocks/${mock.id}`).send(updated);
  expect(r.status).toBe(200);
  expect(r.body.name).toBe("Renamed");
  expect(r.body.path).toBe("/people/:id");

  r = await api().delete(`/api/mocks/${mock.id}`);
  expect(r.status).toBe(204);
  expect((await api().get(`/api/mocks/${mock.id}`)).status).toBe(404);
});

test("validation errors", async () => {
  const post = (body) => api().post("/api/mocks").send(body);
  expect((await post(mockPayload({ scenarios: [] }))).status).toBe(422);
  expect((await post(mockPayload({ method: "FETCH" }))).status).toBe(422);
  expect((await post(mockPayload({ path: "/a?b=1" }))).status).toBe(422);
  expect((await post(mockPayload({ active_scenario_id: "missing" }))).status).toBe(422);
});

test("validation errors use the FastAPI format the frontend reads", async () => {
  const r = await api()
    .post("/api/mocks")
    .send(mockPayload({ scenarios: [] }));
  expect(r.body.detail).toEqual([
    expect.objectContaining({
      loc: ["body", "scenarios"],
      msg: "List should have at least 1 item after validation",
    }),
  ]);
});

test("duplicate method and path conflict", async () => {
  expect((await api().post("/api/mocks").send(mockPayload())).status).toBe(201);
  const r = await api()
    .post("/api/mocks")
    .send(mockPayload({ path: "/users/:userId" }));
  expect(r.status).toBe(409);
  expect(r.body.detail).toMatch(/already exists/);
  // Same path with another method is fine.
  expect(
    (
      await api()
        .post("/api/mocks")
        .send(mockPayload({ method: "DELETE" }))
    ).status,
  ).toBe(201);
});

test("toggle and active scenario", async () => {
  const mock = (await api().post("/api/mocks").send(mockPayload())).body;

  let r = await api().patch(`/api/mocks/${mock.id}/toggle`);
  expect(r.body.enabled).toBe(false);
  r = await api().patch(`/api/mocks/${mock.id}/toggle`).send({ enabled: true });
  expect(r.body.enabled).toBe(true);

  r = await api().patch(`/api/mocks/${mock.id}/active-scenario`).send({ scenario_id: "nf" });
  expect(r.body.active_scenario_id).toBe("nf");
  r = await api().patch(`/api/mocks/${mock.id}/active-scenario`).send({ scenario_id: "zzz" });
  expect(r.status).toBe(422);
});

test("duplicate mock", async () => {
  const mock = (await api().post("/api/mocks").send(mockPayload())).body;
  const first = (await api().post(`/api/mocks/${mock.id}/duplicate`)).body;
  const second = (await api().post(`/api/mocks/${mock.id}/duplicate`)).body;
  expect(first.path).toBe("/users/:id/copy");
  expect(second.path).toBe("/users/:id/copy-2");
  expect(first.enabled).toBe(false);
});

test("list filters", async () => {
  await api().post("/api/mocks").send(mockPayload());
  await api()
    .post("/api/mocks")
    .send(mockPayload({ name: "Orders", method: "POST", path: "/orders" }));
  expect((await api().get("/api/mocks").query({ method: "POST" })).body).toHaveLength(1);
  expect((await api().get("/api/mocks").query({ search: "order" })).body).toHaveLength(1);
});

test("invalid id is 404", async () => {
  expect((await api().get("/api/mocks/not-an-id")).status).toBe(404);
});
