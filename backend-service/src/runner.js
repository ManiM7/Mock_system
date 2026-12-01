// The mock runner: find the mock for a request, wait for its delay, build the response
// and save everything in the history. Used for live calls and for replays.
const Mock = require("./models/mock");
const RequestLog = require("./models/requestLog");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** "/api/users/" -> "/api/users" (always one leading slash, no trailing slash). */
function cleanPath(path) {
  const parts = path.split("/").filter((part) => part !== "");
  return "/" + parts.join("/");
}

/** Pick a Content-Type when the mock does not set one. */
function guessContentType(body) {
  try {
    JSON.parse(body);
    return "application/json";
  } catch {
    return "text/plain; charset=utf-8";
  }
}

/**
 * Run one request through the mocks and record it.
 * request = { method, path, query: [{name, value}], headers: [{name, value}], body }
 */
async function runMock(request, replayOf = null) {
  const start = Date.now();
  const mock = await Mock.findOne({ method: request.method, path: request.path });

  let status;
  let headers;
  let body;

  if (!mock) {
    status = 404;
    headers = [{ name: "Content-Type", value: "application/json" }];
    body = JSON.stringify({ error: `No mock found for ${request.method} ${request.path}` });
  } else if (!mock.enabled) {
    status = 503;
    headers = [{ name: "Content-Type", value: "application/json" }];
    body = JSON.stringify({ error: `Mock "${mock.name}" is disabled` });
  } else {
    if (mock.delay_ms > 0) await sleep(mock.delay_ms);
    status = mock.status_code;
    headers = mock.headers.map((h) => ({ name: h.name, value: h.value }));
    body = mock.body || "";
    const hasContentType = headers.some((h) => h.name.toLowerCase() === "content-type");
    if (!hasContentType && body) headers.push({ name: "Content-Type", value: guessContentType(body) });
  }

  const log = await RequestLog.create({
    timestamp: new Date(),
    mock_id: mock ? mock._id : null,
    mock_name: mock ? mock.name : null,
    is_replay: replayOf !== null,
    replay_of: replayOf,
    method: request.method,
    path: request.path,
    query: request.query,
    headers: request.headers,
    body: request.body,
    status_code: status,
    response_headers: headers,
    response_body: body,
    duration_ms: Date.now() - start,
  });

  return { status, headers, body, log };
}

/** Express handler for every request under /mock/... */
async function handleMockRequest(req, res) {
  const url = new URL(req.originalUrl, "http://localhost");

  // req.rawHeaders is [name1, value1, name2, value2, ...]
  const headers = [];
  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    headers.push({ name: req.rawHeaders[i].toLowerCase(), value: req.rawHeaders[i + 1] });
  }

  const result = await runMock({
    method: req.method,
    path: cleanPath(url.pathname.slice("/mock".length)),
    query: [...url.searchParams].map(([name, value]) => ({ name, value })),
    headers,
    body: typeof req.body === "string" ? req.body : "",
  });

  res.status(result.status);
  for (const h of result.headers) {
    // The server sets these itself; a wrong value would break the response.
    if (["content-length", "transfer-encoding"].includes(h.name.toLowerCase())) continue;
    res.setHeader(h.name, h.value);
  }
  res.end(result.body);
}

module.exports = { runMock, handleMockRequest, cleanPath };
