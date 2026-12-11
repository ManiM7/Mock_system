// /api/history: list, inspect, replay and clear recorded requests.
const express = require("express");

const RequestLog = require("../models/requestLog");
const { runMock } = require("../runner");

const router = express.Router();

// Newest first. Bodies and headers are left out of the list; they are in the details.
router.get("/", (_req, res) => {
  res.json(RequestLog.listSummaries(200));
});

router.get("/:id", (req, res) => {
  const log = RequestLog.findById(req.params.id);
  if (!log) return res.status(404).json({ error: "History entry not found" });
  res.json(log);
});

// Send the recorded request through the mocks again; it is saved as a NEW entry.
router.post("/:id/replay", async (req, res) => {
  const original = RequestLog.findById(req.params.id);
  if (!original) return res.status(404).json({ error: "History entry not found" });

  const result = await runMock(
    {
      method: original.method,
      path: original.path,
      query: original.query,
      headers: original.headers,
      body: original.body,
    },
    original.id,
  );
  res.status(201).json(result.log);
});

router.delete("/", (_req, res) => {
  res.json({ deleted: RequestLog.clear() });
});

module.exports = router;
