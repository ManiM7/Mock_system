const { Types } = require("mongoose");

const { notFound } = require("./errors");

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Convert a URL id to a MongoDB ObjectId, answering 404 (not 500) when it is malformed. */
function parseObjectId(value, what = "Resource") {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) throw notFound(what);
  return new Types.ObjectId(value);
}

/** ObjectId -> string, keeping null as null. */
const idOrNull = (value) => (value === null || value === undefined ? null : String(value));

/**
 * JSON text exactly like Python's json.dumps(data, indent=2): non-ASCII characters are escaped
 * as \uXXXX. Used for generated error bodies and the demo data, so they stay byte-identical.
 */
function pyJsonDumps(data) {
  return JSON.stringify(data, null, 2).replace(
    /[\u0080-￿]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

module.exports = { parseObjectId, idOrNull, pyJsonDumps };
