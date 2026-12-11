// Example mocks, added only when the database has no mocks yet.
const db = require("./db");
const Mock = require("./models/mock");

const JSON_HEADER = [{ name: "Content-Type", value: "application/json" }];

const DEMO_MOCKS = [
  {
    name: "List users",
    method: "GET",
    path: "/api/users",
    status_code: 200,
    headers: JSON_HEADER,
    body: JSON.stringify(
      [
        { id: 1, name: "Alice" },
        { id: 2, name: "Bob" },
      ],
      null,
      2,
    ),
    delay_ms: 0,
    enabled: true,
  },
  {
    name: "Create user (slow)",
    method: "POST",
    path: "/api/users",
    status_code: 201,
    headers: JSON_HEADER,
    body: JSON.stringify({ id: 3, name: "Charlie" }, null, 2),
    delay_ms: 1000,
    enabled: true,
  },
  {
    name: "Server error example",
    method: "GET",
    path: "/api/error",
    status_code: 500,
    headers: JSON_HEADER,
    body: JSON.stringify({ error: "Something went wrong" }, null, 2),
    delay_ms: 0,
    enabled: true,
  },
  {
    name: "Disabled example",
    method: "GET",
    path: "/api/orders",
    status_code: 200,
    headers: JSON_HEADER,
    body: "[]",
    delay_ms: 0,
    enabled: false,
  },
];

function seedDemoData() {
  if (Mock.count() > 0) return;
  db.transaction(() => DEMO_MOCKS.forEach((mock) => Mock.create(mock)));
  console.log(`Added ${DEMO_MOCKS.length} demo mocks`);
}

module.exports = { seedDemoData };
