// Core mock engine: resolve an incoming request to a mock, build the response and produce the
// history log document. Used both by live HTTP calls (runtime/router.js) and by replays.
const { setTimeout: sleep } = require("node:timers/promises");
const { Types } = require("mongoose");

const { settings } = require("../config");
const log = require("../logger");
const { Mock } = require("../models/mock");
const { RequestLog } = require("../models/requestLog");
const { matchPath, mostSpecific } = require("../paths");
const { pyJsonDumps } = require("../utils");

// Headers the server computes itself; copying user-configured values would corrupt the response.
const HOP_BY_HOP = new Set(["content-length", "transfer-encoding", "connection", "keep-alive", "upgrade"]);
const NO_BODY_STATUSES = new Set([204, 304]);

/**
 * @typedef {object} IncomingRequest
 * @property {string} method
 * @property {string} path          normalised, without the /mock prefix
 * @property {string} full_url
 * @property {[string, string][]} query_params
 * @property {[string, string][]} headers
 * @property {Buffer} body
 * @property {string|null} client_ip
 */

/** Represent a body for storage: UTF-8 text when possible, base64 otherwise. */
function encodeBody(raw, limit) {
  const truncated = raw.length > limit;
  const data = raw.subarray(0, limit);
  let text;
  let encoding = "utf-8";
  if (truncated) {
    // The cut may split a character in two: drop the broken piece.
    text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(data).replaceAll("�", "");
  } else {
    try {
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data);
    } catch {
      text = data.toString("base64");
      encoding = "base64";
    }
  }
  return { body: text, body_encoding: encoding, body_size: raw.length, body_truncated: truncated };
}

function decodeBody(body, encoding) {
  return Buffer.from(body ?? "", encoding === "base64" ? "base64" : "utf8");
}

/** Content-Type for a scenario that has none configured, guessed from its body. */
function guessContentType(body) {
  const text = body.trim();
  if (text.startsWith("{") || text.startsWith("[")) {
    try {
      JSON.parse(text);
      return "application/json";
    } catch {
      // not JSON after all
    }
  }
  if (text.startsWith("<")) {
    return text.slice(0, 200).toLowerCase().includes("<html")
      ? "text/html; charset=utf-8"
      : "application/xml";
  }
  return "text/plain; charset=utf-8";
}

/** Case-insensitive lookup in a list of [name, value] pairs. */
function headerValue(headers, name) {
  const wanted = name.toLowerCase();
  const found = headers.find(([key]) => key.toLowerCase() === wanted);
  return found ? found[1] : null;
}

/** Find the mock for a method + path: { mock, pathParams, outcome }. */
async function resolve(method, path) {
  const candidatesFor = async (m) => {
    const docs = await Mock.find({ method: m }).lean();
    return docs.flatMap((doc) => {
      const params = matchPath(doc.path, path);
      return params ? [{ doc, params }] : [];
    });
  };

  let candidates = await candidatesFor(method);
  // HEAD falls back to the GET mock, like real HTTP servers do.
  if (method === "HEAD" && !candidates.some((c) => c.doc.enabled)) {
    candidates = candidates.concat(await candidatesFor("GET"));
  }

  const enabled = candidates.filter((c) => c.doc.enabled);
  const [pool, outcome] = enabled.length ? [enabled, "matched"] : [candidates, "disabled"];
  if (!pool.length) return { mock: null, pathParams: {}, outcome: "no_match" };
  const best = mostSpecific(pool, (c) => c.doc.path);
  return { mock: best.doc, pathParams: best.params, outcome };
}

/**
 * Run one request through the mocks.
 * @param {IncomingRequest} req
 * @returns {Promise<{status: number, headers: [string, string][], body: Buffer, logDoc: object}>}
 */
async function execute(req, { replayedFrom = null } = {}) {
  const started = performance.now();
  const logId = new Types.ObjectId();
  const timestamp = new Date();
  const method = req.method.toUpperCase();

  const { mock, pathParams, outcome } = await resolve(method, req.path);
  let scenario = null;
  let status;
  let bodyText;
  let headers;

  if (outcome === "matched") {
    scenario = mock.scenarios.find((s) => s.id === mock.active_scenario_id) ?? mock.scenarios[0];
    if (scenario.delay_ms) await sleep(scenario.delay_ms);
    status = scenario.status_code;
    bodyText = scenario.body ?? "";
    headers = (scenario.headers ?? [])
      .filter((h) => !HOP_BY_HOP.has(h.name.toLowerCase()))
      .map((h) => [h.name, h.value ?? ""]);
  } else {
    status = outcome === "disabled" ? 503 : 404;
    const error =
      outcome === "disabled"
        ? `Mock '${mock.name}' for ${method} ${mock.path} is disabled`
        : `No mock configured for ${method} ${req.path}`;
    bodyText = pyJsonDumps({ error, method, path: req.path });
    headers = [["Content-Type", "application/json"]];
  }

  if (headerValue(headers, "content-type") === null && bodyText) {
    headers.push(["Content-Type", guessContentType(bodyText)]);
  }
  headers.push(["X-Mock-Log-Id", String(logId)]);
  if (mock) headers.push(["X-Mock-Id", String(mock._id)]);
  if (scenario) headers.push(["X-Mock-Scenario", scenario.name]);

  const body =
    NO_BODY_STATUSES.has(status) || method === "HEAD" ? Buffer.alloc(0) : Buffer.from(bodyText, "utf8");
  const executionTimeMs = Math.round((performance.now() - started) * 100) / 100;
  const pairs = (list) => list.map(([name, value]) => ({ name, value }));

  const logDoc = {
    _id: logId,
    timestamp,
    outcome,
    mock_id: mock ? mock._id : null,
    mock_name: mock ? mock.name : null,
    scenario_id: scenario ? scenario.id : null,
    scenario_name: scenario ? scenario.name : null,
    request: {
      method,
      path: req.path,
      full_url: req.full_url,
      query_params: pairs(req.query_params),
      path_params: pathParams,
      headers: pairs(req.headers),
      content_type: headerValue(req.headers, "content-type"),
      ...encodeBody(req.body, settings.maxLoggedBodyBytes),
    },
    response: {
      status_code: status,
      headers: pairs(headers),
      ...encodeBody(body, settings.maxLoggedBodyBytes),
    },
    execution_time_ms: executionTimeMs,
    is_replay: replayedFrom !== null,
    replayed_from: replayedFrom,
    client_ip: req.client_ip,
  };
  return { status, headers, body, logDoc };
}

/** Store a history entry. Never throws: a logging failure must not break the mock response. */
async function saveLog(logDoc) {
  try {
    await RequestLog.create(logDoc);
  } catch (err) {
    log.error(`Failed to save request log ${logDoc._id}`, err);
  }
}

module.exports = { execute, saveLog, encodeBody, decodeBody, guessContentType };
