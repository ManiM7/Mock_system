// Builds the Express application (without starting it), so tests can use it directly.
const express = require("express");

const { settings } = require("./config");
const { cors } = require("./cors");
const { notFoundHandler, errorHandler } = require("./errors");
const historyRouter = require("./history/router");
const mocksRouter = require("./mocks/router");
const { serveMock } = require("./runtime/router");

// Parse JSON bodies, also when the client sends no Content-Type (FastAPI accepted that too).
const isJson = (req) => {
  const type = req.headers["content-type"];
  return !type || /^application\/([\w.-]+\+)?json\b/i.test(type);
};

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Behind the nginx proxy: take the client IP / protocol from X-Forwarded-* headers.
  app.set("trust proxy", true);

  app.use(cors(settings.corsOrigins));

  // JSON parsing only for the management API; the mock runner reads raw bytes itself.
  app.use("/api", express.json({ limit: "20mb", type: isJson }));
  app.use("/api/mocks", mocksRouter);
  app.use("/api/history", historyRouter);
  // Mock runner. "*path" is Express 5's named wildcard: /mock/users/42 -> req.params.path = ["users", "42"]
  app.all("/mock", serveMock);
  app.all("/mock/*path", serveMock);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
