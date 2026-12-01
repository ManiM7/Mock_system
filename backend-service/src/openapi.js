// OpenAPI (Swagger) description of the API, shown at /docs and served as /openapi.json.
// Request body schemas are generated from the Zod schemas, so docs and validation always agree.
const { z } = require("zod");

const { settings } = require("./config");
const {
  HTTP_METHODS,
  MockFields,
  Scenario,
  KeyValue,
  ToggleIn,
  ActiveScenarioIn,
} = require("./mocks/schemas");

const fromZod = (schema) => {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  return json;
};

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema) => ({ content: { "application/json": { schema } } });
const nullable = (type) => ({ type: [type, "null"] });

const Pair = { type: "object", properties: { name: { type: "string" }, value: { type: "string" } } };
const bodyProps = {
  body: { type: "string" },
  body_encoding: { type: "string", enum: ["utf-8", "base64"] },
  body_size: { type: "integer" },
  body_truncated: { type: "boolean" },
};
const Outcome = { type: "string", enum: ["matched", "no_match", "disabled"] };

const schemas = {
  KeyValue: fromZod(KeyValue),
  Scenario: fromZod(Scenario),
  MockIn: fromZod(MockFields),
  Mock: {
    allOf: [
      ref("MockIn"),
      {
        type: "object",
        properties: {
          id: { type: "string" },
          created_at: { type: "string", format: "date-time" },
          updated_at: { type: "string", format: "date-time" },
        },
      },
    ],
  },
  ToggleIn: fromZod(ToggleIn),
  ActiveScenarioIn: fromZod(ActiveScenarioIn),
  RequestLog: {
    type: "object",
    properties: {
      id: { type: "string" },
      timestamp: { type: "string", format: "date-time" },
      outcome: Outcome,
      mock_id: nullable("string"),
      mock_name: nullable("string"),
      scenario_id: nullable("string"),
      scenario_name: nullable("string"),
      request: {
        type: "object",
        properties: {
          method: { type: "string" },
          path: { type: "string" },
          full_url: { type: "string" },
          query_params: { type: "array", items: Pair },
          path_params: { type: "object", additionalProperties: { type: "string" } },
          headers: { type: "array", items: Pair },
          ...bodyProps,
          content_type: nullable("string"),
        },
      },
      response: {
        type: "object",
        properties: {
          status_code: { type: "integer" },
          headers: { type: "array", items: Pair },
          ...bodyProps,
        },
      },
      execution_time_ms: { type: "number" },
      is_replay: { type: "boolean" },
      replayed_from: nullable("string"),
      client_ip: nullable("string"),
    },
  },
  HistoryPage: {
    type: "object",
    properties: {
      items: { type: "array", items: { type: "object", description: "Summary of a RequestLog" } },
      total: { type: "integer" },
      page: { type: "integer" },
      size: { type: "integer" },
    },
  },
  Error: {
    type: "object",
    properties: { detail: { description: "Message, or a list of validation problems" } },
  },
};

const errors = (...codes) =>
  Object.fromEntries(codes.map((c) => [c, { description: "Error", ...json(ref("Error")) }]));

const idParam = (name) => ({ name, in: "path", required: true, schema: { type: "string" } });
const queryParam = (name, schema, description) => ({ name, in: "query", schema, description });

const mockPath = { parameters: [idParam("mockId")] };
const logPath = { parameters: [idParam("logId")] };

const mockRunner = Object.fromEntries(
  HTTP_METHODS.map((m) => [
    m.toLowerCase(),
    {
      tags: ["runtime"],
      summary: `Call a configured ${m} mock`,
      description: "Any request under /mock/ is matched against the configured mocks.",
      parameters: [{ name: "path", in: "path", required: true, schema: { type: "string" } }],
      responses: { default: { description: "The active scenario's response (404 no mock, 503 disabled)" } },
    },
  ]),
);

const spec = {
  openapi: "3.1.0",
  info: {
    title: settings.appName,
    version: "1.0.0",
    description:
      "Create mock APIs under `/api/mocks`, call them under `/mock/<path>`, " +
      "and inspect or replay recorded requests under `/api/history`.",
  },
  paths: {
    "/api/mocks": {
      get: {
        tags: ["mocks"],
        summary: "List mocks",
        parameters: [
          queryParam("search", { type: "string", maxLength: 200 }),
          queryParam("method", { type: "string", enum: HTTP_METHODS }),
          queryParam("enabled", { type: "boolean" }),
        ],
        responses: {
          200: { description: "OK", ...json({ type: "array", items: ref("Mock") }) },
          ...errors(422),
        },
      },
      post: {
        tags: ["mocks"],
        summary: "Create a mock",
        requestBody: { required: true, ...json(ref("MockIn")) },
        responses: { 201: { description: "Created", ...json(ref("Mock")) }, ...errors(409, 422) },
      },
    },
    "/api/mocks/{mockId}": {
      ...mockPath,
      get: {
        tags: ["mocks"],
        summary: "Get a mock",
        responses: { 200: { description: "OK", ...json(ref("Mock")) }, ...errors(404) },
      },
      put: {
        tags: ["mocks"],
        summary: "Replace a mock",
        requestBody: { required: true, ...json(ref("MockIn")) },
        responses: { 200: { description: "OK", ...json(ref("Mock")) }, ...errors(404, 409, 422) },
      },
      delete: {
        tags: ["mocks"],
        summary: "Delete a mock",
        responses: { 204: { description: "Deleted" }, ...errors(404) },
      },
    },
    "/api/mocks/{mockId}/toggle": {
      ...mockPath,
      patch: {
        tags: ["mocks"],
        summary: "Enable/disable a mock (omit `enabled` to flip it)",
        requestBody: { required: false, ...json(ref("ToggleIn")) },
        responses: { 200: { description: "OK", ...json(ref("Mock")) }, ...errors(404, 422) },
      },
    },
    "/api/mocks/{mockId}/active-scenario": {
      ...mockPath,
      patch: {
        tags: ["mocks"],
        summary: "Choose the active scenario",
        requestBody: { required: true, ...json(ref("ActiveScenarioIn")) },
        responses: { 200: { description: "OK", ...json(ref("Mock")) }, ...errors(404, 422) },
      },
    },
    "/api/mocks/{mockId}/duplicate": {
      ...mockPath,
      post: {
        tags: ["mocks"],
        summary: "Copy a mock to a free path (disabled)",
        responses: { 201: { description: "Created", ...json(ref("Mock")) }, ...errors(404, 409) },
      },
    },
    "/api/history": {
      get: {
        tags: ["history"],
        summary: "List recorded requests (newest first)",
        parameters: [
          queryParam("page", { type: "integer", minimum: 1, default: 1 }),
          queryParam("size", { type: "integer", minimum: 1, maximum: 200, default: 25 }),
          queryParam("method", { type: "string", enum: HTTP_METHODS }),
          queryParam("status_code", { type: "integer", minimum: 100, maximum: 599 }),
          queryParam("status_class", { type: "integer", minimum: 1, maximum: 5 }, "e.g. 2 for 2xx"),
          queryParam("outcome", Outcome),
          queryParam("mock_id", { type: "string" }),
          queryParam("search", { type: "string", maxLength: 200 }),
          queryParam("is_replay", { type: "boolean" }),
          queryParam("date_from", { type: "string", format: "date-time" }),
          queryParam("date_to", { type: "string", format: "date-time" }),
        ],
        responses: { 200: { description: "OK", ...json(ref("HistoryPage")) }, ...errors(404, 422) },
      },
      delete: {
        tags: ["history"],
        summary: "Clear the history (optionally only for one mock)",
        parameters: [queryParam("mock_id", { type: "string" })],
        responses: {
          200: {
            description: "OK",
            ...json({ type: "object", properties: { deleted: { type: "integer" } } }),
          },
          ...errors(404),
        },
      },
    },
    "/api/history/{logId}": {
      ...logPath,
      get: {
        tags: ["history"],
        summary: "Get one recorded request",
        responses: { 200: { description: "OK", ...json(ref("RequestLog")) }, ...errors(404) },
      },
      delete: {
        tags: ["history"],
        summary: "Delete one recorded request",
        responses: { 204: { description: "Deleted" }, ...errors(404) },
      },
    },
    "/api/history/{logId}/replay": {
      ...logPath,
      post: {
        tags: ["history"],
        summary: "Replay a recorded request (stored as a new entry)",
        responses: { 201: { description: "Created", ...json(ref("RequestLog")) }, ...errors(404, 422) },
      },
    },
    "/mock/{path}": mockRunner,
    "/health": {
      get: {
        tags: ["health"],
        summary: "Health check (also pings MongoDB)",
        responses: {
          200: { description: "OK", ...json({ type: "object", properties: { status: { type: "string" } } }) },
        },
      },
    },
  },
  components: { schemas },
};

module.exports = { spec };
