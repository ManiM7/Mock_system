// Database operations for mocks.
const { Mock } = require("../models/mock");
const { HttpError, notFound } = require("../errors");
const { pathKey } = require("../paths");

const DUPLICATE_KEY = 11000; // MongoDB error code for a unique index violation

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Database document -> API response (same fields and order as before). */
function toOut(doc) {
  return {
    name: doc.name,
    description: doc.description ?? "",
    method: doc.method,
    path: doc.path,
    enabled: doc.enabled,
    scenarios: (doc.scenarios ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      status_code: s.status_code,
      headers: (s.headers ?? []).map((h) => ({ name: h.name, value: h.value ?? "" })),
      body: s.body ?? "",
      delay_ms: s.delay_ms ?? 0,
    })),
    active_scenario_id: doc.active_scenario_id ?? null,
    id: String(doc._id),
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  };
}

async function conflict(data) {
  const existing = await Mock.findOne(
    { method: data.method, path_key: pathKey(data.path) },
    { name: 1, path: 1 },
  ).lean();
  const who = existing ? ` ('${existing.name}' at ${existing.path})` : "";
  return new HttpError(
    409,
    `A mock for ${data.method} ${data.path} already exists${who}. ` +
      "Add a scenario to the existing mock instead, or use a different path.",
  );
}

const toDocument = (data) => ({ ...data, path_key: pathKey(data.path) });

async function listMocks({ search, method, enabled } = {}) {
  const query = {};
  if (search) {
    const pattern = { $regex: escapeRegex(search), $options: "i" };
    query.$or = [{ name: pattern }, { path: pattern }, { description: pattern }];
  }
  if (method) query.method = method.toUpperCase();
  if (enabled !== undefined) query.enabled = enabled;
  const docs = await Mock.find(query).sort({ updated_at: -1 }).lean();
  return docs.map(toOut);
}

async function getMock(mockId) {
  const doc = await Mock.findById(mockId).lean();
  if (!doc) throw notFound("Mock");
  return toOut(doc);
}

async function createMock(data) {
  const now = new Date();
  try {
    const created = await Mock.create({ ...toDocument(data), created_at: now, updated_at: now });
    return toOut(created.toObject());
  } catch (err) {
    if (err.code === DUPLICATE_KEY) throw await conflict(data);
    throw err;
  }
}

async function updateMock(mockId, data) {
  let doc;
  try {
    doc = await Mock.findOneAndUpdate(
      { _id: mockId },
      { $set: { ...toDocument(data), updated_at: new Date() } },
      { returnDocument: "after", lean: true },
    );
  } catch (err) {
    if (err.code === DUPLICATE_KEY) throw await conflict(data);
    throw err;
  }
  if (!doc) throw notFound("Mock");
  return toOut(doc);
}

async function deleteMock(mockId) {
  const result = await Mock.deleteOne({ _id: mockId });
  if (result.deletedCount === 0) throw notFound("Mock");
}

async function setEnabled(mockId, enabled) {
  if (enabled === null) enabled = !(await getMock(mockId)).enabled;
  const doc = await Mock.findOneAndUpdate(
    { _id: mockId },
    { $set: { enabled, updated_at: new Date() } },
    { returnDocument: "after", lean: true },
  );
  if (!doc) throw notFound("Mock");
  return toOut(doc);
}

async function setActiveScenario(mockId, scenarioId) {
  const doc = await Mock.findOneAndUpdate(
    { _id: mockId, "scenarios.id": scenarioId },
    { $set: { active_scenario_id: scenarioId, updated_at: new Date() } },
    { returnDocument: "after", lean: true },
  );
  if (!doc) {
    await getMock(mockId); // 404 if the mock itself is missing
    throw new HttpError(422, "Unknown scenario id");
  }
  return toOut(doc);
}

/** Copy a mock to a free path ("<path>/copy", "<path>/copy-2", ...), disabled. */
async function duplicateMock(mockId) {
  const source = await getMock(mockId);
  const { id, created_at, updated_at, ...data } = source;
  data.name = [...`${source.name} (copy)`].slice(0, 120).join("");
  data.enabled = false;
  const base = source.path.replace(/\/+$/, "");
  for (let attempt = 1; attempt < 100; attempt++) {
    data.path = `${base}/${attempt === 1 ? "copy" : `copy-${attempt}`}`;
    const taken = await Mock.exists({ method: data.method, path_key: pathKey(data.path) });
    if (!taken) return createMock(data);
  }
  throw new HttpError(409, "Could not find a free path for the copy");
}

module.exports = {
  listMocks,
  getMock,
  createMock,
  updateMock,
  deleteMock,
  setEnabled,
  setActiveScenario,
  duplicateMock,
};
