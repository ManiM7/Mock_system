// Settings come from environment variables (Docker) or from the .env file (local).
require("dotenv").config({ quiet: true });

module.exports = {
  port: Number(process.env.PORT || 8000),
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017",
  mongoDb: process.env.MONGO_DB || "mock_sandbox",
  seedDemoData: (process.env.SEED_DEMO_DATA || "true") === "true",
};
