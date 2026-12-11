// Start: open the SQLite database, add demo mocks, then listen for requests.
const app = require("./app");
const config = require("./config");
const db = require("./db");
const { seedDemoData } = require("./seed");

function start() {
  db.open(config.dbFile);
  console.log(`Using SQLite database ${config.dbFile}`);

  if (config.seedDemoData) seedDemoData();

  const server = app.listen(config.port, () => {
    console.log(`Backend running on http://localhost:${config.port}`);
    if (app.locals.servesUi) console.log(`UI available at  http://localhost:${config.port}`);
  });

  // Close the database cleanly on Ctrl+C or when stopped, so nothing is left half-written.
  const stop = () => {
    server.close();
    db.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

try {
  start();
} catch (err) {
  console.error("Could not start the backend:", err.message);
  process.exit(1);
}
