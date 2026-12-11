// One history entry: a request that reached /mock/... and the response we sent back.
// Stored in the "request_logs" table (see db.js).
const { randomUUID } = require("node:crypto");

const db = require("../db");

// Columns of the history list: headers and bodies are left out (they are in the details).
const SUMMARY_COLUMNS =
  "id, timestamp, mock_id, mock_name, is_replay, replay_of, method, path, query, status_code, duration_ms";

/** Database row -> the object the API sends. */
function fromRow(row) {
  if (!row) return null;
  const log = {
    id: row.id,
    timestamp: row.timestamp,
    mock_id: row.mock_id,
    mock_name: row.mock_name,
    is_replay: row.is_replay === 1,
    replay_of: row.replay_of,
    method: row.method,
    path: row.path,
    query: JSON.parse(row.query),
    status_code: row.status_code,
    duration_ms: row.duration_ms,
  };
  if ("headers" in row) {
    log.headers = JSON.parse(row.headers);
    log.body = row.body;
    log.response_headers = JSON.parse(row.response_headers);
    log.response_body = row.response_body;
  }
  return log;
}

/** Newest first, without headers and bodies. */
function listSummaries(limit = 200) {
  return db
    .get()
    .prepare(`SELECT ${SUMMARY_COLUMNS} FROM request_logs ORDER BY timestamp DESC, rowid DESC LIMIT ?`)
    .all(limit)
    .map(fromRow);
}

function findById(id) {
  return fromRow(db.get().prepare("SELECT * FROM request_logs WHERE id = ?").get(id));
}

function create(entry) {
  const id = randomUUID();
  db.get()
    .prepare(
      `INSERT INTO request_logs (id, timestamp, mock_id, mock_name, is_replay, replay_of, method, path, query,
         headers, body, status_code, response_headers, response_body, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      (entry.timestamp ?? new Date()).toISOString(),
      entry.mock_id ?? null,
      entry.mock_name ?? null,
      entry.is_replay ? 1 : 0,
      entry.replay_of ?? null,
      entry.method,
      entry.path,
      JSON.stringify(entry.query ?? []),
      JSON.stringify(entry.headers ?? []),
      entry.body ?? "",
      entry.status_code,
      JSON.stringify(entry.response_headers ?? []),
      entry.response_body ?? "",
      entry.duration_ms,
    );
  return findById(id);
}

/** Delete every entry; returns how many were deleted. */
function clear() {
  return Number(db.get().prepare("DELETE FROM request_logs").run().changes);
}

module.exports = { listSummaries, findById, create, clear };
