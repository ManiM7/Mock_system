// Builds the Express application (without starting it), so tests can use it directly.
const express = require("express");
const swaggerUi = require("swagger-ui-express");

const { settings } = require("./config");
const { cors } = require("./cors");
const db = require("./db");
const { notFoundHandler, errorHandler } = require("./errors");
const { spec } = require("./openapi");
const historyRouter = require("./history/router");
const mocksRouter = require("./mocks/router");
const { serveMock } = require("./runtime/router");

// Parse JSON bodies, also when the client sends no Content-Type (FastAPI accepted that too).
const isJson = (req) => {
  const type = req.headers["content-type"];
  return !type || /^application\/([\w.-]+\+)?json\b/i.test(type);
};

// Swagger UI page for /docs. swagger-ui-express links its files relatively ("./swagger-ui.css"),
// which only works at "/docs/". The frontend's nginx forwards exactly "/docs" and "/api/...",
// so the page links to its files under /api/docs/ instead; that way it works on port 8000 and 8080.
const DOCS_ASSETS = "/api/docs/";
const docsHtml = swaggerUi
  .generateHTML(spec, { customSiteTitle: `${settings.appName} - API docs` })
  .replace(/(href|src)="\.\//g, `$1="${DOCS_ASSETS}`);

function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Behind the nginx proxy: take the client IP / protocol from X-Forwarded-* headers.
  app.set("trust proxy", true);

  app.use(cors(settings.corsOrigins));

  app.get("/health", async (_req, res) => {
    await db.ping(); // fails (500) when MongoDB is unreachable
    res.json({ status: "ok" });
  });

  // API docs
  app.get("/openapi.json", (_req, res) => res.json(spec));
  app.get("/docs", (_req, res) => res.type("html").send(docsHtml));
  app.use(DOCS_ASSETS, swaggerUi.serveFiles(spec));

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
