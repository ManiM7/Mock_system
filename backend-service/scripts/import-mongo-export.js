// One-time import of data exported from the old MongoDB version of this app into SQLite.
//
// 1. Export (with the old MongoDB running):
//      mongoexport --db mock_sandbox --collection mocks        --jsonArray > mocks.json
//      mongoexport --db mock_sandbox --collection request_logs --jsonArray > request_logs.json
// 2. Import (from backend-service):
//      node --experimental-sqlite scripts/import-mongo-export.js mocks.json request_logs.json
//
// Ids are kept, so replays stay linked to their originals. Rows that already exist are skipped.
const fs = require("node:fs");

const db = require("../src/db");
const config = require("../src/config");

const [mocksFile, logsFile] = process.argv.slice(2);
if (!mocksFile) {
  console.error(
    "Usage: node --experimental-sqlite scripts/import-mongo-export.js mocks.json [request_logs.json]",
  );
  process.exit(1);
}

// mongoexport writes ids as {"$oid": "..."} and dates as {"$date": "..."}.
const id = (v) => (v && typeof v === "object" && "$oid" in v ? v.$oid : (v ?? null));
const date = (v) => {
  const raw = v && typeof v === "object" && "$date" in v ? v.$date : v;
  const d = new Date(typeof raw === "object" && raw?.$numberLong ? Number(raw.$numberLong) : raw);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};
const pairs = (list) =>
  JSON.stringify((list ?? []).map((p) => ({ name: p.name ?? "", value: p.value ?? "" })));
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const d = db.open(config.dbFile);
const insertMock = d.prepare(
  `INSERT OR IGNORE INTO mocks (id, name, method, path, status_code, headers, body, delay_ms, enabled, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const insertLog = d.prepare(
  `INSERT OR IGNORE INTO request_logs (id, timestamp, mock_id, mock_name, is_replay, replay_of, method, path, query,
     headers, body, status_code, response_headers, response_body, duration_ms)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

const result = db.transaction(() => {
  let mocks = 0;
  let logs = 0;
  for (const m of read(mocksFile)) {
    mocks += Number(
      insertMock.run(
        id(m._id),
        m.name || `${m.method} ${m.path}`,
        m.method,
        m.path,
        m.status_code ?? 200,
        pairs(m.headers),
        m.body ?? "",
        m.delay_ms ?? 0,
        m.enabled === false ? 0 : 1,
        date(m.created_at),
        date(m.updated_at ?? m.created_at),
      ).changes,
    );
  }
  for (const l of logsFile ? read(logsFile) : []) {
    logs += Number(
      insertLog.run(
        id(l._id),
        date(l.timestamp),
        id(l.mock_id),
        l.mock_name ?? null,
        l.is_replay ? 1 : 0,
        id(l.replay_of),
        l.method ?? "GET",
        l.path ?? "/",
        pairs(l.query),
        pairs(l.headers),
        l.body ?? "",
        l.status_code ?? 0,
        pairs(l.response_headers),
        l.response_body ?? "",
        l.duration_ms ?? 0,
      ).changes,
    );
  }
  return { mocks, logs };
});

db.close();
console.log(`Imported ${result.mocks} mocks and ${result.logs} history entries into ${config.dbFile}`);
