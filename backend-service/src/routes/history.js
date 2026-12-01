// /api/history: list, inspect, replay and clear recorded requests.
const express = require("express");

const RequestLog = require("../models/requestLog");
const { runMock } = require("../runner");

const router = express.Router();

// Newest first. Bodies and headers are left out of the list; they are in the details.
router.get("/", async (_req, res) => {
  const logs = await RequestLog.find()
    .sort({ timestamp: -1 })
    .limit(200)
    .select("-headers -body -response_headers -response_body");
  res.json(logs);
});

router.get("/:id", async (req, res) => {
  const log = await RequestLog.findById(req.params.id);
  if (!log) return res.status(404).json({ error: "History entry not found" });
  res.json(log);
});

// Send the recorded request through the mocks again; it is saved as a NEW entry.
router.post("/:id/replay", async (req, res) => {
  const original = await RequestLog.findById(req.params.id);
  if (!original) return res.status(404).json({ error: "History entry not found" });

  const result = await runMock(
    {
      method: original.method,
      path: original.path,
      query: original.query,
      headers: original.headers,
      body: original.body,
    },
    original._id,
  );
  res.status(201).json(result.log);
});

router.delete("/", async (_req, res) => {
  const result = await RequestLog.deleteMany({});
  res.json({ deleted: result.deletedCount });
});

module.exports = router;
