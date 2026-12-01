// Errors and the error-handling middleware.
// Responses use the same JSON shapes as FastAPI, because the frontend reads them:
//   { "detail": "Mock not found" }                                  (most errors)
//   { "detail": [{ "type", "loc", "msg", "input" }, ...] }          (422 validation errors)
const log = require("./logger");

/** An error that should be sent to the client with a given status code. */
class HttpError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : "HTTP error");
    this.status = status;
    this.detail = detail;
  }
}

const notFound = (what) => new HttpError(404, `${what} not found`);

/** 422 error with a FastAPI-style list of problems. */
const validationError = (issues) => new HttpError(422, issues);

/** Express "catch-all" for unknown routes. */
function notFoundHandler(_req, res) {
  res.status(404).json({ detail: "Not Found" });
}

/** Express error handler: must keep 4 arguments so Express recognises it. */
function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ detail: err.detail });
  }
  // Malformed JSON body (thrown by express.json()).
  if (err.type === "entity.parse.failed") {
    return res.status(422).json({
      detail: [{ type: "json_invalid", loc: ["body", 0], msg: "JSON decode error", input: {} }],
    });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ detail: "Request body is too large" });
  }
  log.error(err);
  res.status(500).type("text/plain").send("Internal Server Error");
}

module.exports = { HttpError, notFound, validationError, notFoundHandler, errorHandler };
