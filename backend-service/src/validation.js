// Zod validation helpers that report errors in FastAPI/Pydantic's format, e.g.
//   422 { "detail": [{ "type": "missing", "loc": ["body", "scenarios"], "msg": "Field required", "input": {...} }] }
// The frontend turns `loc` + `msg` into the message shown to the user.
const { z } = require("zod");

const { validationError } = require("./errors");

const TYPE_NAMES = {
  string: "string",
  number: "number",
  int: "integer",
  boolean: "boolean",
  array: "list",
  object: "dictionary or object",
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function quoteList(values) {
  const quoted = values.map((v) => `'${v}'`);
  return quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} or ${quoted.at(-1)}` : quoted[0];
}

/** Translate one Zod issue into Pydantic's { type, msg } wording. */
function describe(issue) {
  const missing = issue.input === undefined && ["invalid_type", "invalid_value"].includes(issue.code);
  if (missing) return { type: "missing", msg: "Field required" };

  const { minimum: min, maximum: max } = issue;
  switch (issue.code) {
    case "invalid_type": {
      const name = TYPE_NAMES[issue.expected] ?? issue.expected;
      return { type: `${issue.expected}_type`, msg: `Input should be a valid ${name}` };
    }
    case "invalid_value":
      return { type: "literal_error", msg: `Input should be ${quoteList(issue.values)}` };
    case "too_small":
      if (issue.origin === "string")
        return { type: "string_too_short", msg: `String should have at least ${plural(min, "character")}` };
      if (issue.origin === "array")
        return {
          type: "too_short",
          msg: `List should have at least ${plural(min, "item")} after validation`,
        };
      return issue.inclusive
        ? { type: "greater_than_equal", msg: `Input should be greater than or equal to ${min}` }
        : { type: "greater_than", msg: `Input should be greater than ${min}` };
    case "too_big":
      if (issue.origin === "string")
        return { type: "string_too_long", msg: `String should have at most ${plural(max, "character")}` };
      if (issue.origin === "array")
        return { type: "too_long", msg: `List should have at most ${plural(max, "item")} after validation` };
      return issue.inclusive
        ? { type: "less_than_equal", msg: `Input should be less than or equal to ${max}` }
        : { type: "less_than", msg: `Input should be less than ${max}` };
    case "custom":
      return { type: "value_error", msg: `Value error, ${issue.message}` };
    default:
      return { type: issue.code, msg: issue.message };
  }
}

function toDetail(issues, where) {
  return issues.map((issue) => {
    const { type, msg } = describe(issue);
    return { type, loc: [where, ...issue.path], msg, input: issue.input ?? null };
  });
}

/** Validate a JSON request body; throws a 422 HttpError when invalid. */
function parseBody(schema, body) {
  if (body === undefined) {
    throw validationError([{ type: "missing", loc: ["body"], msg: "Field required", input: null }]);
  }
  const result = schema.safeParse(body, { reportInput: true });
  if (!result.success) throw validationError(toDetail(result.error.issues, "body"));
  return result.data;
}

/** Validate query-string parameters (`?page=2&size=10`); repeated keys use the last value. */
function parseQuery(schema, query) {
  const values = {};
  for (const key of Object.keys(schema.shape)) {
    const raw = query[key];
    if (raw !== undefined) values[key] = Array.isArray(raw) ? raw.at(-1) : raw;
  }
  const result = schema.safeParse(values, { reportInput: true });
  if (!result.success) throw validationError(toDetail(result.error.issues, "query"));
  return result.data;
}

/** A model-level rule failed (e.g. duplicate scenario ids): 422 pointing at the whole body. */
function bodyValueError(message, input) {
  return validationError([{ type: "value_error", loc: ["body"], msg: `Value error, ${message}`, input }]);
}

// ---- Query-string types: everything arrives as text, so convert like FastAPI does ----

const TRUE = new Set(["1", "on", "t", "true", "y", "yes"]);
const FALSE = new Set(["0", "off", "f", "false", "n", "no"]);

const queryBool = z.preprocess((v) => {
  if (typeof v !== "string") return v;
  const s = v.trim().toLowerCase();
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return false;
  return v;
}, z.boolean());

/** Whole number from the query string, e.g. queryInt(z.int().min(1)) */
const queryInt = (inner = z.int()) =>
  z.preprocess((v) => (typeof v === "string" && /^\s*[+-]?\d+\s*$/.test(v) ? Number(v) : v), inner);

/** ISO date-time; a value without a time zone is read as UTC (like PyMongo does). */
const queryDate = z.preprocess((v) => {
  if (typeof v !== "string") return v;
  const s = v.trim();
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const date = new Date(hasZone || !s.includes("T") ? s : `${s}Z`);
  return Number.isNaN(date.getTime()) ? v : date;
}, z.date());

module.exports = { parseBody, parseQuery, bodyValueError, queryBool, queryInt, queryDate };
