// Application settings, read from environment variables or a .env file.
// Real environment variables win over values in .env (that's how Docker passes config in).
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const TRUE_VALUES = new Set(["1", "true", "t", "yes", "y", "on"]);

function readBool(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  return TRUE_VALUES.has(raw.trim().toLowerCase());
}

function readInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) throw new Error(`Environment variable ${name} must be a whole number`);
  return value;
}

function readString(name, fallback) {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === "" ? fallback : raw.trim();
}

const corsOrigins = readString("CORS_ORIGINS", "http://localhost:5173,http://localhost:8080");

const settings = Object.freeze({
  appName: "Mock & Replay Sandbox",
  port: readInt("PORT", 8000),
  mongoUri: readString("MONGO_URI", "mongodb://localhost:27017"),
  mongoDb: readString("MONGO_DB", "mock_sandbox"),
  // Origins allowed to call the API directly from a browser (dev only; in Docker nginx proxies).
  corsOrigins: corsOrigins
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  // Delete history entries older than this many days (0 = keep forever).
  historyTtlDays: readInt("HISTORY_TTL_DAYS", 0),
  // Request/response bodies larger than this are truncated in the history log.
  maxLoggedBodyBytes: readInt("MAX_LOGGED_BODY_BYTES", 1_000_000),
  // Insert a few example mocks on startup when the mocks collection is empty.
  seedDemoData: readBool("SEED_DEMO_DATA", true),
});

module.exports = { settings };
