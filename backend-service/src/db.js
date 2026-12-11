// The database: one SQLite file, using the SQLite engine built into Node.js.
// No database server to install or start.
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const config = require("./config");

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS mocks (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    method      TEXT NOT NULL,
    path        TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    headers     TEXT NOT NULL DEFAULT '[]', -- JSON: [{ name, value }]
    body        TEXT NOT NULL DEFAULT '',
    delay_ms    INTEGER NOT NULL DEFAULT 0,
    enabled     INTEGER NOT NULL DEFAULT 1, -- 0 or 1
    created_at  TEXT NOT NULL,              -- ISO date
    updated_at  TEXT NOT NULL,
    UNIQUE (method, path)                   -- only one mock per method + path
  );

  CREATE TABLE IF NOT EXISTS request_logs (
    id               TEXT PRIMARY KEY,
    timestamp        TEXT NOT NULL,
    mock_id          TEXT,                  -- null when no mock matched
    mock_name        TEXT,
    is_replay        INTEGER NOT NULL DEFAULT 0,
    replay_of        TEXT,                  -- the original entry, for replays
    method           TEXT NOT NULL,
    path             TEXT NOT NULL,
    query            TEXT NOT NULL DEFAULT '[]',
    headers          TEXT NOT NULL DEFAULT '[]',
    body             TEXT NOT NULL DEFAULT '',
    status_code      INTEGER NOT NULL,
    response_headers TEXT NOT NULL DEFAULT '[]',
    response_body    TEXT NOT NULL DEFAULT '',
    duration_ms      INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS request_logs_by_time ON request_logs (timestamp DESC);
`;

let db = null;

/** Open (and create if needed) the database. Called once at startup. */
function open(file = config.dbFile) {
  if (db) return db;
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

/** The open database (throws if open() was not called). */
function get() {
  if (!db) throw new Error("Database is not open");
  return db;
}

function close() {
  if (db) db.close();
  db = null;
}

/** Run fn inside one transaction: everything is saved, or nothing. */
function transaction(fn) {
  const d = get();
  d.exec("BEGIN");
  try {
    const result = fn();
    d.exec("COMMIT");
    return result;
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

/** True when err is a UNIQUE constraint violation. */
const isUniqueError = (err) => err?.errcode === 2067 || /UNIQUE constraint failed/.test(err?.message ?? "");

module.exports = { open, get, close, transaction, isUniqueError };
