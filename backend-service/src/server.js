// Start: connect to MongoDB, add demo mocks, then listen for requests.
const mongoose = require("mongoose");

const app = require("./app");
const config = require("./config");
const { seedDemoData } = require("./seed");

async function start() {
  await mongoose.connect(config.mongoUri, { dbName: config.mongoDb });
  console.log(`Connected to MongoDB database "${config.mongoDb}"`);

  if (config.seedDemoData) await seedDemoData();

  app.listen(config.port, () => {
    console.log(`Backend running on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error("Could not start the backend:", err.message);
  process.exit(1);
});
