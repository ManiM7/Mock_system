// CORS, behaving like FastAPI's CORSMiddleware.
//
// Why not the popular `cors` package? It answers EVERY OPTIONS request itself, which would hide
// OPTIONS mocks. Here only a real browser preflight (OPTIONS + Origin + Access-Control-Request-Method)
// is answered; any other OPTIONS request reaches the mock runner as usual.
const ALLOW_METHODS = "DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT";
const EXPOSE_HEADERS = "X-Mock-Log-Id, X-Mock-Id, X-Mock-Scenario";

function cors(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  const allowAll = allowed.has("*");

  return function corsMiddleware(req, res, next) {
    const origin = req.headers.origin;
    if (!origin) return next();
    const ok = allowAll || allowed.has(origin);

    const isPreflight = req.method === "OPTIONS" && req.headers["access-control-request-method"];
    if (isPreflight) {
      res.vary("Origin");
      if (!ok) return res.status(400).type("text/plain").send("Disallowed CORS origin");
      res.set({
        "Access-Control-Allow-Origin": allowAll ? "*" : origin,
        "Access-Control-Allow-Methods": ALLOW_METHODS,
        "Access-Control-Max-Age": "600",
      });
      const requested = req.headers["access-control-request-headers"];
      if (requested) res.set("Access-Control-Allow-Headers", requested);
      return res.status(200).type("text/plain").send("OK");
    }

    if (ok) {
      res.set({
        "Access-Control-Allow-Origin": allowAll ? "*" : origin,
        "Access-Control-Expose-Headers": EXPOSE_HEADERS,
      });
      if (!allowAll) res.vary("Origin");
    }
    next();
  };
}

module.exports = { cors };
