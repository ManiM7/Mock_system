// Health check, API docs and seed data.
const { api, useTestDatabase } = require("./helpers");
const { seedDemoData, DEMO_MOCKS } = require("../src/seed");

useTestDatabase();

test("health check pings the database", async () => {
  const r = await api().get("/health");
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ status: "ok" });
});

test("Swagger UI at /docs loads its files from /api/docs/ (reachable through nginx)", async () => {
  const page = await api().get("/docs");
  expect(page.status).toBe(200);
  expect(page.text).toContain('src="/api/docs/swagger-ui-bundle.js"');
  expect((await api().get("/api/docs/swagger-ui-bundle.js")).status).toBe(200);

  const openapi = await api().get("/openapi.json");
  expect(openapi.body.paths).toHaveProperty("/api/mocks");
});

test("demo data is inserted once, only into an empty database", async () => {
  await seedDemoData();
  await seedDemoData();
  const mocks = (await api().get("/api/mocks")).body;
  expect(mocks).toHaveLength(DEMO_MOCKS.length);
  expect((await api().get("/mock/api/orders")).status).toBe(503); // the disabled demo mock
});

test("unknown routes answer like FastAPI", async () => {
  const r = await api().get("/api/unknown");
  expect(r.status).toBe(404);
  expect(r.body).toEqual({ detail: "Not Found" });
});
