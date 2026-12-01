// The "request_logs" collection: one document per request that reached the mock runner
// (matched, unmatched or disabled), including replays.
const { Schema, model } = require("mongoose");

const requestLogSchema = new Schema(
  {
    timestamp: Date,
    outcome: String, // "matched" | "no_match" | "disabled"
    mock_id: { type: Schema.Types.ObjectId, default: null },
    mock_name: { type: String, default: null },
    scenario_id: { type: String, default: null },
    scenario_name: { type: String, default: null },
    // Stored as-is (method, path, headers, body, ...); shape documented in runtime/engine.js.
    request: Schema.Types.Mixed,
    response: Schema.Types.Mixed,
    execution_time_ms: Number,
    is_replay: { type: Boolean, default: false },
    replayed_from: { type: Schema.Types.ObjectId, default: null },
    client_ip: { type: String, default: null },
  },
  {
    collection: "request_logs",
    versionKey: false,
    id: false,
    autoIndex: false,
    minimize: false, // keep empty objects such as path_params: {}
  },
);

requestLogSchema.index({ timestamp: -1 });
requestLogSchema.index({ mock_id: 1, timestamp: -1 });
requestLogSchema.index({ replayed_from: 1 });

const RequestLog = model("RequestLog", requestLogSchema);

module.exports = { RequestLog };
