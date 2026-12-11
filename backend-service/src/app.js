// The Express app: connects URLs to the code that handles them.
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");

const config = require("./config");

const mocksRouter = require("./routes/mocks");
const historyRouter = require("./routes/history");
const { handleMockRequest } = require("./runner");

const app = express();

// Management API used by the UI (JSON in, JSON out).
app.use("/api", express.json({ limit: "5mb" }));
app.use("/api/mocks", mocksRouter);
app.use("/api/history", historyRouter);

// Quick check that the backend is up.
app.get("/health", (_req, res) => res.json({ status: "ok" }));

// The mock APIs themselves. The body is read as plain text, whatever its type.
const readBodyAsText = express.text({ type: () => true, limit: "5mb" });
app.all("/mock", readBodyAsText, handleMockRequest);
app.all("/mock/*path", readBodyAsText, handleMockRequest);

// The built React app (after "npm run build" in frontend-service), so one server on one port
// gives the UI, the API and the mocks. During development Vite serves the UI instead.
app.locals.servesUi = fs.existsSync(path.join(config.uiDist, "index.html"));
if (app.locals.servesUi) {
  app.use(express.static(config.uiDist));
  // Any other page address (e.g. /history) is a page of the React app.
  app.get(/^\/(?!api\/|api$).*/, (_req, res) => res.sendFile(path.join(config.uiDist, "index.html")));
}

// Unknown URL
app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// Any error thrown in a route ends up here.
app.use((err, _req, res, _next) => {
  if (err.status) return res.status(err.status).json({ error: err.message }); // e.g. invalid JSON
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
