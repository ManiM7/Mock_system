// Request validation for mocks (the Zod version of the old Pydantic models).
const { randomUUID } = require("node:crypto");
const { z } = require("zod");

const { validateMockPath } = require("../paths");
const { bodyValueError, queryBool } = require("../validation");

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

const newScenarioId = () => randomUUID().replaceAll("-", "").slice(0, 8);

/** A header: kept as a list of pairs so names may repeat. */
const KeyValue = z.object({
  name: z.string().min(1).max(256),
  value: z.string().max(8192).default(""),
});

/** One possible response of a mock (e.g. "Success", "Not found", "Slow 500"). */
const Scenario = z.object({
  id: z.string().min(1).max(64).default(newScenarioId),
  name: z.string().min(1).max(100),
  status_code: z.int().min(200).max(599),
  headers: z
    .array(KeyValue)
    .max(100)
    .default(() => []),
  body: z.string().max(5_000_000).default(""),
  delay_ms: z.int().min(0).max(60_000).default(0),
});

const HttpMethod = z.enum(HTTP_METHODS);

const MockFields = z.object({
  name: z.string().max(120).default(""),
  description: z.string().max(1000).default(""),
  // " get " -> "GET"
  method: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v), HttpMethod),
  path: z
    .string()
    .min(1)
    .max(2048)
    .transform((value, ctx) => {
      try {
        return validateMockPath(value);
      } catch (err) {
        ctx.addIssue({ code: "custom", message: err.message, input: value });
        return z.NEVER;
      }
    }),
  enabled: z.boolean().default(true),
  scenarios: z.array(Scenario).min(1).max(50),
  active_scenario_id: z.string().nullable().default(null),
});

/**
 * Rules that look at the mock as a whole. They run only after every field is valid,
 * like Pydantic's model_validator(mode="after").
 */
function finalizeMock(data, rawBody) {
  const ids = data.scenarios.map((s) => s.id);
  if (new Set(ids).size !== ids.length) throw bodyValueError("Scenario ids must be unique", rawBody);
  if (data.active_scenario_id === null) {
    data.active_scenario_id = ids[0];
  } else if (!ids.includes(data.active_scenario_id)) {
    throw bodyValueError("active_scenario_id must be the id of one of the scenarios", rawBody);
  }
  if (!data.name.trim()) data.name = `${data.method} ${data.path}`;
  data.name = data.name.trim();
  return data;
}

/** PATCH /toggle body: set `enabled`, or leave it out to flip the current state. */
const ToggleIn = z.object({ enabled: z.boolean().nullable().default(null) });

const ActiveScenarioIn = z.object({ scenario_id: z.string() });

const ListMocksQuery = z.object({
  search: z.string().max(200).optional(),
  method: HttpMethod.optional(),
  enabled: queryBool.optional(),
});

module.exports = {
  HTTP_METHODS,
  HttpMethod,
  KeyValue,
  Scenario,
  MockFields,
  finalizeMock,
  ToggleIn,
  ActiveScenarioIn,
  ListMocksQuery,
};
