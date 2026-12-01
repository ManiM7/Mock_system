// Entry point: connect to MongoDB, add demo data, then start listening for HTTP requests.
const { createApp } = require("./app");
const { settings } = require("./config");
const db = require("./db");
const log = require("./logger");
const { seedDemoData } = require("./seed");

async function main() {
  await db.connect();
  if (settings.seedDemoData) await seedDemoData();

  const server = createApp().listen(settings.port, "0.0.0.0", () => {
    log.info(`Backend listening on http://localhost:${settings.port}  (API docs: /docs)`);
  });

  // Stop cleanly on Ctrl+C or "docker stop": finish open requests, then close the database.
  const shutdown = (signal) => {
    log.info(`${signal} received, shutting down`);
    server.close(async () => {
      await db.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10_000).unref(); // don't wait forever (e.g. a 60 s mock delay)
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  log.error("Could not start the backend:", err);
  process.exit(1);
});
