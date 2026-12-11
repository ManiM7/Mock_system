// Settings come from environment variables or from the .env file.
const path = require("node:path");
require("dotenv").config({ quiet: true });

const root = path.resolve(__dirname, "..");

module.exports = {
  port: Number(process.env.PORT || 8000),
  // The SQLite database file (created on first start). ":memory:" keeps nothing on disk (tests).
  dbFile: process.env.DB_FILE || path.join(root, "data", "mock-sandbox.db"),
  seedDemoData: (process.env.SEED_DEMO_DATA || "true") === "true",
  // The built React app (npm run build in frontend-service). Served by the backend when present.
  uiDist: process.env.UI_DIST || path.join(root, "..", "frontend-service", "dist"),
};
