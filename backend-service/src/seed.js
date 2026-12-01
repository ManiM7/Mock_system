// Example mocks inserted on first start so the sandbox is usable straight away.
const log = require("./logger");
const { Mock } = require("./models/mock");
const { MockFields, finalizeMock } = require("./mocks/schemas");
const { createMock } = require("./mocks/service");
const { pyJsonDumps: j } = require("./utils");

const JSON_HEADER = [{ name: "Content-Type", value: "application/json" }];

const DEMO_MOCKS = [
  {
    name: "List users",
    description:
      "Returns a list of users. Switch to the 'Empty list' or 'Server error' scenario to test edge cases.",
    method: "GET",
    path: "/api/users",
    scenarios: [
      {
        id: "ok",
        name: "Success",
        status_code: 200,
        headers: JSON_HEADER,
        body: j([
          { id: 1, name: "Alice", email: "alice@example.com" },
          { id: 2, name: "Bob", email: "bob@example.com" },
        ]),
      },
      { id: "empty", name: "Empty list", status_code: 200, headers: JSON_HEADER, body: "[]" },
      {
        id: "err",
        name: "Server error",
        status_code: 500,
        headers: JSON_HEADER,
        body: j({ error: "Internal Server Error" }),
      },
    ],
  },
  {
    name: "Get user by id",
    description: "Path parameter example: /api/users/:id matches /api/users/42.",
    method: "GET",
    path: "/api/users/:id",
    scenarios: [
      {
        id: "ok",
        name: "Found",
        status_code: 200,
        headers: JSON_HEADER,
        body: j({ id: 1, name: "Alice", email: "alice@example.com" }),
      },
      {
        id: "nf",
        name: "Not found",
        status_code: 404,
        headers: JSON_HEADER,
        body: j({ error: "User not found" }),
      },
    ],
  },
  {
    name: "Create user",
    description: "Answers 201 after a short delay; switch to 'Validation error' to test 400 handling.",
    method: "POST",
    path: "/api/users",
    scenarios: [
      {
        id: "created",
        name: "Created",
        status_code: 201,
        delay_ms: 300,
        headers: [...JSON_HEADER, { name: "Location", value: "/api/users/3" }],
        body: j({ id: 3, name: "Charlie", email: "charlie@example.com" }),
      },
      {
        id: "bad",
        name: "Validation error",
        status_code: 400,
        headers: JSON_HEADER,
        body: j({ error: "email is required" }),
      },
    ],
  },
  {
    name: "Delete user",
    method: "DELETE",
    path: "/api/users/:id",
    scenarios: [{ id: "ok", name: "Deleted", status_code: 204 }],
  },
  {
    name: "Slow payment gateway",
    description: "Simulates a slow upstream: 3 second delay, then a 504 timeout in the second scenario.",
    method: "POST",
    path: "/api/payments",
    scenarios: [
      {
        id: "slow",
        name: "Slow success",
        status_code: 200,
        delay_ms: 3000,
        headers: JSON_HEADER,
        body: j({ status: "paid", transactionId: "txn_123" }),
      },
      {
        id: "timeout",
        name: "Gateway timeout",
        status_code: 504,
        delay_ms: 5000,
        headers: JSON_HEADER,
        body: j({ error: "Upstream timed out" }),
      },
    ],
  },
  {
    name: "Legacy orders endpoint",
    description: "Disabled on purpose: calling it returns 503 so you can see how disabled mocks behave.",
    method: "GET",
    path: "/api/orders",
    enabled: false,
    scenarios: [{ id: "ok", name: "Success", status_code: 200, headers: JSON_HEADER, body: "[]" }],
  },
];

async function seedDemoData() {
  if ((await Mock.estimatedDocumentCount()) > 0) return;
  for (const data of DEMO_MOCKS) {
    await createMock(finalizeMock(MockFields.parse(data), data));
  }
  log.info(`Inserted ${DEMO_MOCKS.length} demo mocks`);
}

module.exports = { seedDemoData, DEMO_MOCKS };
