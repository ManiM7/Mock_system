// MongoDB connection (through Mongoose) and index setup.
const mongoose = require("mongoose");

const { settings } = require("./config");
const log = require("./logger");
const { Mock } = require("./models/mock");
const { RequestLog } = require("./models/requestLog");

const TTL_INDEX_NAME = "timestamp_ttl";

async function connect(uri = settings.mongoUri, dbName = settings.mongoDb, driverOptions = {}) {
  await mongoose.connect(uri, { ...driverOptions, dbName, autoIndex: false });
  await ping();
  await ensureIndexes(settings.historyTtlDays);
  log.info(`Connected to MongoDB database '${dbName}'`);
  return mongoose.connection;
}

async function disconnect() {
  await mongoose.disconnect();
}

async function ping() {
  await mongoose.connection.db.admin().command({ ping: 1 });
}

async function ensureIndexes(historyTtlDays) {
  // Creates the indexes declared in the models (no-op when they already exist).
  await Mock.createIndexes();
  await RequestLog.createIndexes();

  // Optional TTL index: MongoDB deletes history entries older than N days by itself.
  const logs = RequestLog.collection;
  const existing = await logs.indexes();
  const ttl = existing.find((i) => i.name === TTL_INDEX_NAME);
  if (historyTtlDays > 0) {
    const seconds = historyTtlDays * 86400;
    if (ttl?.expireAfterSeconds !== seconds) {
      if (ttl) await logs.dropIndex(TTL_INDEX_NAME);
      try {
        await logs.createIndex({ timestamp: 1 }, { name: TTL_INDEX_NAME, expireAfterSeconds: seconds });
      } catch (err) {
        log.warn(`Could not create TTL index: ${err.message}`);
      }
    }
  } else if (ttl) {
    await logs.dropIndex(TTL_INDEX_NAME);
  }
}

module.exports = { connect, disconnect, ping };
