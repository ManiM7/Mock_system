// HTTP routes for /api/mocks.
// Express 5 passes errors thrown in async handlers to the error handler automatically.
const express = require("express");

const service = require("./service");
const { MockFields, finalizeMock, ToggleIn, ActiveScenarioIn, ListMocksQuery } = require("./schemas");
const { parseBody, parseQuery } = require("../validation");
const { parseObjectId } = require("../utils");

const router = express.Router();

const mockId = (req) => parseObjectId(req.params.mockId, "Mock");
const mockBody = (req) => finalizeMock(parseBody(MockFields, req.body), req.body);

router.get("/", async (req, res) => {
  res.json(await service.listMocks(parseQuery(ListMocksQuery, req.query)));
});

router.post("/", async (req, res) => {
  res.status(201).json(await service.createMock(mockBody(req)));
});

router.get("/:mockId", async (req, res) => {
  res.json(await service.getMock(mockId(req)));
});

router.put("/:mockId", async (req, res) => {
  const data = mockBody(req); // body is checked before the id, like FastAPI did
  res.json(await service.updateMock(mockId(req), data));
});

router.delete("/:mockId", async (req, res) => {
  await service.deleteMock(mockId(req));
  res.status(204).end();
});

router.patch("/:mockId/toggle", async (req, res) => {
  // The body is optional: no body (or no "enabled") flips the current state.
  const { enabled } = req.body === undefined ? { enabled: null } : parseBody(ToggleIn, req.body);
  res.json(await service.setEnabled(mockId(req), enabled));
});

router.patch("/:mockId/active-scenario", async (req, res) => {
  const { scenario_id } = parseBody(ActiveScenarioIn, req.body);
  res.json(await service.setActiveScenario(mockId(req), scenario_id));
});

router.post("/:mockId/duplicate", async (req, res) => {
  res.status(201).json(await service.duplicateMock(mockId(req)));
});

module.exports = router;
