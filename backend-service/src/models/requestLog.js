// One history entry: a request that reached /mock/... and the response we sent back.
const mongoose = require("mongoose");

const pairSchema = new mongoose.Schema({ name: String, value: String }, { _id: false });

const requestLogSchema = new mongoose.Schema(
  {
    timestamp: Date,
    mock_id: mongoose.Schema.Types.ObjectId, // null when no mock matched
    mock_name: String,
    is_replay: Boolean,
    replay_of: mongoose.Schema.Types.ObjectId, // the original entry, for replays

    // Request
    method: String,
    path: String,
    query: [pairSchema], // ?page=2 -> [{ name: "page", value: "2" }]
    headers: [pairSchema],
    body: String,

    // Response
    status_code: Number,
    response_headers: [pairSchema],
    response_body: String,
    duration_ms: Number, // execution time, including the delay
  },
  {
    collection: "request_logs",
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  },
);

module.exports = mongoose.model("RequestLog", requestLogSchema);
