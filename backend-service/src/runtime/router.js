// The mock runner: every request under /mock/... is answered by a configured mock.
const { execute, saveLog } = require("./engine");
const log = require("../logger");
const { HTTP_METHODS } = require("../mocks/schemas");
const { normalizePath } = require("../paths");

/** Read the request body as raw bytes (it may be JSON, text, an image, ...). */
function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Header list in arrival order; repeated headers are kept. Names in lower case. */
function headerPairs(req) {
  const pairs = [];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    pairs.push([req.rawHeaders[i].toLowerCase(), req.rawHeaders[i + 1]]);
  }
  return pairs;
}

async function serve(req, res) {
  if (!HTTP_METHODS.includes(req.method)) {
    return res.status(405).json({ detail: "Method Not Allowed" });
  }

  // Express 5 gives the named wildcard "*path" as an array of path segments.
  const segments = req.params.path ?? [];
  const incoming = {
    method: req.method,
    path: normalizePath(segments.join("/")),
    full_url: `${req.protocol}://${req.get("host")}${req.originalUrl}`,
    query_params: [...new URL(req.originalUrl, "http://localhost").searchParams],
    headers: headerPairs(req),
    body: await readRawBody(req),
    client_ip: req.ip ? req.ip.replace(/^::ffff:/, "") : null,
  };

  const result = await execute(incoming);
  // Saved before answering, so the entry is already in the history when the caller gets the response.
  await saveLog(result.logDoc);

  res.status(result.status);
  for (const [name, value] of result.headers) {
    try {
      // Node's own appendHeader, not Express's res.append: Express would rewrite
      // "Content-Type: application/json" to "application/json; charset=utf-8".
      res.appendHeader(name, value);
    } catch (err) {
      log.warn(`Skipping invalid response header '${name}': ${err.message}`);
    }
  }
  // res.end (not res.send): send exactly the configured body and headers, nothing added by Express.
  res.end(result.body);
}

module.exports = { serveMock: serve };
