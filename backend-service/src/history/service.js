// Database operations for the request history, including replay.
const { HttpError, notFound } = require("../errors");
const { RequestLog } = require("../models/requestLog");
const { execute, saveLog, decodeBody } = require("../runtime/engine");
const { idOrNull } = require("../utils");

// The list view does not need bodies and headers, so they are not loaded.
const SUMMARY_PROJECTION = {
  "request.body": 0,
  "request.headers": 0,
  "response.body": 0,
  "response.headers": 0,
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Like Python's urllib.parse.quote_plus: spaces become "+", and !'()* are escaped. */
const quotePlus = (text) =>
  encodeURIComponent(text)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%20/g, "+");

const pairs = (list) => (list ?? []).map((p) => ({ name: p.name, value: p.value }));

function bodyFields(part) {
  return {
    body: part.body ?? "",
    body_encoding: part.body_encoding ?? "utf-8",
    body_size: part.body_size ?? 0,
    body_truncated: part.body_truncated ?? false,
  };
}

/** Full history entry, as returned by GET /api/history/:id */
function toOut(doc) {
  const req = doc.request;
  const res = doc.response;
  return {
    id: String(doc._id),
    timestamp: doc.timestamp,
    outcome: doc.outcome,
    mock_id: idOrNull(doc.mock_id),
    mock_name: doc.mock_name ?? null,
    scenario_id: doc.scenario_id ?? null,
    scenario_name: doc.scenario_name ?? null,
    request: {
      method: req.method,
      path: req.path,
      full_url: req.full_url,
      query_params: pairs(req.query_params),
      path_params: req.path_params ?? {},
      headers: pairs(req.headers),
      ...bodyFields(req),
      content_type: req.content_type ?? null,
    },
    response: {
      status_code: res.status_code,
      headers: pairs(res.headers),
      ...bodyFields(res),
    },
    execution_time_ms: doc.execution_time_ms,
    is_replay: doc.is_replay ?? false,
    replayed_from: idOrNull(doc.replayed_from),
    client_ip: doc.client_ip ?? null,
  };
}

/** Short entry for the history list. */
function toSummary(doc) {
  const req = doc.request;
  return {
    id: String(doc._id),
    timestamp: doc.timestamp,
    outcome: doc.outcome,
    method: req.method,
    path: req.path,
    query_string: (req.query_params ?? []).map((p) => `${quotePlus(p.name)}=${quotePlus(p.value)}`).join("&"),
    status_code: doc.response.status_code,
    mock_id: idOrNull(doc.mock_id),
    mock_name: doc.mock_name ?? null,
    scenario_name: doc.scenario_name ?? null,
    execution_time_ms: doc.execution_time_ms,
    is_replay: doc.is_replay ?? false,
    replayed_from: idOrNull(doc.replayed_from),
  };
}

/** Turn the list filters into a MongoDB query. */
function buildQuery(f) {
  const query = {};
  if (f.method) query["request.method"] = f.method.toUpperCase();
  if (f.status_code !== undefined) {
    query["response.status_code"] = f.status_code;
  } else if (f.status_class !== undefined) {
    query["response.status_code"] = { $gte: f.status_class * 100, $lt: f.status_class * 100 + 100 };
  }
  if (f.outcome) query.outcome = f.outcome;
  if (f.mock_id) query.mock_id = f.mock_id;
  if (f.search) {
    const pattern = { $regex: escapeRegex(f.search), $options: "i" };
    query.$or = [{ "request.path": pattern }, { mock_name: pattern }];
  }
  if (f.is_replay !== undefined) query.is_replay = f.is_replay;
  if (f.date_from || f.date_to) {
    query.timestamp = {};
    if (f.date_from) query.timestamp.$gte = f.date_from;
    if (f.date_to) query.timestamp.$lte = f.date_to;
  }
  return query;
}

async function listLogs(query, page, size) {
  const [docs, total] = await Promise.all([
    RequestLog.find(query, SUMMARY_PROJECTION)
      .sort({ timestamp: -1 })
      .skip((page - 1) * size)
      .limit(size)
      .lean(),
    RequestLog.countDocuments(query),
  ]);
  return { items: docs.map(toSummary), total, page, size };
}

async function getDoc(logId) {
  const doc = await RequestLog.findById(logId).lean();
  if (!doc) throw notFound("History entry");
  return doc;
}

async function getLog(logId) {
  return toOut(await getDoc(logId));
}

/** Send a recorded request through the mock engine again, as a new history entry. */
async function replay(logId) {
  const original = await getDoc(logId);
  const req = original.request;
  if (req.body_truncated) {
    throw new HttpError(
      422,
      "This request's body was too large to store completely, so it cannot be replayed exactly.",
    );
  }
  const incoming = {
    method: req.method,
    path: req.path,
    full_url: req.full_url,
    query_params: (req.query_params ?? []).map((p) => [p.name, p.value]),
    headers: (req.headers ?? []).map((h) => [h.name, h.value]),
    body: decodeBody(req.body, req.body_encoding),
    client_ip: "replay",
  };
  const result = await execute(incoming, { replayedFrom: original._id });
  await saveLog(result.logDoc);
  return toOut(result.logDoc);
}

async function deleteLog(logId) {
  const result = await RequestLog.deleteOne({ _id: logId });
  if (result.deletedCount === 0) throw notFound("History entry");
}

async function clearLogs(query) {
  const result = await RequestLog.deleteMany(query);
  return result.deletedCount;
}

module.exports = { buildQuery, listLogs, getLog, replay, deleteLog, clearLogs };
