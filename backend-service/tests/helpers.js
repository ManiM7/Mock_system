// Shared test setup (the Jest version of tests/conftest.py).
// Each test gets its own temporary database, which is dropped afterwards.
const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");

const db = require("../src/db");
const { createApp } = require("../src/app");

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ?? "mongodb://localhost:27017/?serverSelectionTimeoutMS=2000";

// The MongoDB driver loads Node's "os" module with a dynamic import(), which Jest's sandbox does not
// support; the driver would then send an empty handshake that the server rejects. Handing it the
// module directly avoids that. Only needed under Jest; the real server uses the driver defaults.
const DRIVER_OPTIONS = { runtimeAdapters: { os: require("node:os") } };

let app;

/** Supertest client for the app: api().get("/api/mocks") */
const api = () => request(app);

/** Call once at the top of a test file that needs the API + database. */
function useTestDatabase() {
  beforeEach(async () => {
    const name = `mock_sandbox_test_${randomBytes(4).toString("hex")}`;
    try {
      await db.connect(TEST_MONGO_URI, name, DRIVER_OPTIONS);
    } catch (err) {
      throw new Error(
        `MongoDB is not reachable at ${TEST_MONGO_URI}. Start it with "docker compose up -d mongo" ` +
          `or set TEST_MONGO_URI. (${err.message})`,
      );
    }
    app = createApp();
  });

  afterEach(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await db.disconnect();
  });
}

function mockPayload(overrides = {}) {
  return {
    name: "Get user",
    method: "GET",
    path: "/users/:id",
    scenarios: [
      {
        id: "ok",
        name: "Success",
        status_code: 200,
        headers: [{ name: "Content-Type", value: "application/json" }],
        body: '{"id": 1}',
      },
      { id: "nf", name: "Not found", status_code: 404, body: '{"error": "nope"}' },
    ],
    ...overrides,
  };
}

module.exports = { api, useTestDatabase, mockPayload };
