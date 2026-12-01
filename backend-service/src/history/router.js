// HTTP routes for /api/history.
const express = require("express");
const { z } = require("zod");

const service = require("./service");
const { HttpMethod } = require("../mocks/schemas");
const { parseObjectId } = require("../utils");
const { parseQuery, queryBool, queryInt, queryDate } = require("../validation");

const OUTCOMES = ["matched", "no_match", "disabled"];

const ListHistoryQuery = z.object({
  page: queryInt(z.int().min(1)).default(1),
  size: queryInt(z.int().min(1).max(200)).default(25),
  method: HttpMethod.optional(),
  status_code: queryInt(z.int().min(100).max(599)).optional(),
  status_class: queryInt(z.int().min(1).max(5)).optional(), // e.g. 2 for 2xx
  outcome: z.enum(OUTCOMES).optional(),
  mock_id: z.string().optional(),
  search: z.string().max(200).optional(),
  is_replay: queryBool.optional(),
  date_from: queryDate.optional(),
  date_to: queryDate.optional(),
});

const ClearHistoryQuery = z.object({ mock_id: z.string().optional() });

const router = express.Router();
const logId = (req) => parseObjectId(req.params.logId, "History entry");

router.get("/", async (req, res) => {
  const { page, size, ...filters } = parseQuery(ListHistoryQuery, req.query);
  if (filters.mock_id) filters.mock_id = parseObjectId(filters.mock_id, "Mock");
  res.json(await service.listLogs(service.buildQuery(filters), page, size));
});

router.get("/:logId", async (req, res) => {
  res.json(await service.getLog(logId(req)));
});

router.post("/:logId/replay", async (req, res) => {
  res.status(201).json(await service.replay(logId(req)));
});

router.delete("/:logId", async (req, res) => {
  await service.deleteLog(logId(req));
  res.status(204).end();
});

router.delete("/", async (req, res) => {
  const { mock_id } = parseQuery(ClearHistoryQuery, req.query);
  const query = mock_id ? { mock_id: parseObjectId(mock_id, "Mock") } : {};
  res.json({ deleted: await service.clearLogs(query) });
});

module.exports = router;
