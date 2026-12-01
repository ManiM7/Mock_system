// The Express app: connects URLs to the code that handles them.
const express = require("express");

const mocksRouter = require("./routes/mocks");
const historyRouter = require("./routes/history");
const { handleMockRequest } = require("./runner");

const app = express();

// Management API used by the UI (JSON in, JSON out).
app.use("/api", express.json({ limit: "5mb" }));
app.use("/api/mocks", mocksRouter);
app.use("/api/history", historyRouter);

// Used by Docker to check that the backend is up.
app.get("/health", (_req, res) => res.json({ status: "ok" }));

// The mock APIs themselves. The body is read as plain text, whatever its type.
const readBodyAsText = express.text({ type: () => true, limit: "5mb" });
app.all("/mock", readBodyAsText, handleMockRequest);
app.all("/mock/*path", readBodyAsText, handleMockRequest);

// Unknown URL
app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// Any error thrown in a route ends up here.
app.use((err, _req, res, _next) => {
  if (err.name === "CastError") return res.status(404).json({ error: "Not found" }); // bad id in the URL
  if (err.status) return res.status(err.status).json({ error: err.message }); // e.g. invalid JSON
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
