// Tiny logger: info messages are hidden while the tests run (Jest sets NODE_ENV=test).
const quiet = process.env.NODE_ENV === "test";

const stamp = () => new Date().toISOString();

module.exports = {
  info: (...args) => !quiet && console.info(stamp(), "INFO", ...args),
  warn: (...args) => console.warn(stamp(), "WARN", ...args),
  error: (...args) => console.error(stamp(), "ERROR", ...args),
};
