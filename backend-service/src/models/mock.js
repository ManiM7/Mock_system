// A mock API: when someone calls METHOD /mock<path>, we answer with this response.
const mongoose = require("mongoose");

const headerSchema = new mongoose.Schema({ name: String, value: String }, { _id: false });

const mockSchema = new mongoose.Schema(
  {
    name: String,
    method: String, // GET, POST, PUT, PATCH, DELETE
    path: String, // e.g. /api/users
    status_code: Number, // e.g. 200
    headers: [headerSchema], // e.g. [{ name: "Content-Type", value: "application/json" }]
    body: String,
    delay_ms: Number, // wait this long before answering
    enabled: Boolean,
  },
  {
    collection: "mocks",
    versionKey: false,
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    // Send "id" instead of "_id" to the frontend.
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  },
);

// Only one mock per method + path.
mockSchema.index({ method: 1, path: 1 }, { unique: true });

module.exports = mongoose.model("Mock", mockSchema);
