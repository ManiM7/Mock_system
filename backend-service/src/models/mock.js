// The "mocks" collection: one document per mock API (method + path) with its response scenarios.
// Field names stay snake_case so existing data and the frontend keep working unchanged.
// Input validation happens with Zod (src/mocks/schemas.js); this schema only describes storage.
const { Schema, model } = require("mongoose");

const keyValueSchema = new Schema({ name: String, value: String }, { _id: false, id: false });

const scenarioSchema = new Schema(
  {
    id: String,
    name: String,
    status_code: Number,
    headers: [keyValueSchema],
    body: String,
    delay_ms: Number,
  },
  { _id: false, id: false },
);

const mockSchema = new Schema(
  {
    name: String,
    description: String,
    method: String,
    path: String,
    enabled: Boolean,
    scenarios: [scenarioSchema],
    active_scenario_id: { type: String, default: null },
    // Path with parameter names erased ("/users/:"), so /users/:id and /users/:userId clash.
    path_key: String,
    created_at: Date,
    updated_at: Date,
  },
  {
    collection: "mocks",
    versionKey: false, // no "__v" field: documents look exactly like before the migration
    id: false,
    autoIndex: false, // indexes are created explicitly in db.js
  },
);

// One mock per method + path shape.
mockSchema.index({ method: 1, path_key: 1 }, { unique: true });
mockSchema.index({ updated_at: -1 });

const Mock = model("Mock", mockSchema);

module.exports = { Mock };
