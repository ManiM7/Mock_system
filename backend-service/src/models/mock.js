// A mock API: when someone calls METHOD /mock<path>, we answer with this response.
// Stored in the "mocks" table (see db.js).
const { randomUUID } = require("node:crypto");

const db = require("../db");

/** Database row -> the object the API sends (headers parsed, enabled as a boolean). */
function fromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    method: row.method,
    path: row.path,
    status_code: row.status_code,
    headers: JSON.parse(row.headers),
    body: row.body,
    delay_ms: row.delay_ms,
    enabled: row.enabled === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Thrown when another mock already uses the same method + path. */
class DuplicateMockError extends Error {}

function rethrow(err, data) {
  if (db.isUniqueError(err))
    throw new DuplicateMockError(`A mock for ${data.method} ${data.path} already exists`);
  throw err;
}

/** Newest first. */
function list() {
  return db.get().prepare("SELECT * FROM mocks ORDER BY created_at DESC, rowid DESC").all().map(fromRow);
}

function findById(id) {
  return fromRow(db.get().prepare("SELECT * FROM mocks WHERE id = ?").get(id));
}

function findByRoute(method, path) {
  return fromRow(db.get().prepare("SELECT * FROM mocks WHERE method = ? AND path = ?").get(method, path));
}

function count() {
  return db.get().prepare("SELECT COUNT(*) AS n FROM mocks").get().n;
}

/** data = { name, method, path, status_code, headers, body, delay_ms, enabled } */
function create(data) {
  const now = new Date().toISOString();
  const id = randomUUID();
  try {
    db.get()
      .prepare(
        `INSERT INTO mocks (id, name, method, path, status_code, headers, body, delay_ms, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        data.name,
        data.method,
        data.path,
        data.status_code,
        JSON.stringify(data.headers ?? []),
        data.body ?? "",
        data.delay_ms ?? 0,
        data.enabled === false ? 0 : 1,
        now,
        now,
      );
  } catch (err) {
    rethrow(err, data);
  }
  return findById(id);
}

/** Replace every editable field. Returns null when the mock does not exist. */
function update(id, data) {
  let result;
  try {
    result = db
      .get()
      .prepare(
        `UPDATE mocks SET name = ?, method = ?, path = ?, status_code = ?, headers = ?, body = ?,
           delay_ms = ?, enabled = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        data.name,
        data.method,
        data.path,
        data.status_code,
        JSON.stringify(data.headers ?? []),
        data.body ?? "",
        data.delay_ms ?? 0,
        data.enabled === false ? 0 : 1,
        new Date().toISOString(),
        id,
      );
  } catch (err) {
    rethrow(err, data);
  }
  return result.changes ? findById(id) : null;
}

/** Returns true when a mock was deleted. */
function remove(id) {
  return db.get().prepare("DELETE FROM mocks WHERE id = ?").run(id).changes > 0;
}

module.exports = { list, findById, findByRoute, count, create, update, remove, DuplicateMockError };
