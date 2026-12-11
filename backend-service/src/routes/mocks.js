// /api/mocks: create, list, read, update and delete mocks.
const express = require("express");
const { z } = require("zod");

const Mock = require("../models/mock");
const { cleanPath } = require("../runner");

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/; // characters allowed in an HTTP header name

const mockInput = z.object({
  name: z.string().trim().max(100).default(""),
  method: z.enum(METHODS, { message: "Method must be one of " + METHODS.join(", ") }),
  path: z
    .string()
    .trim()
    .min(1, "Path is required")
    .refine((p) => !/[\s?#]/.test(p), "Path must not contain spaces, ? or #"),
  status_code: z.number().int().min(200, "Status must be 200-599").max(599, "Status must be 200-599"),
  headers: z
    .array(
      z.object({
        name: z.string().trim().regex(HEADER_NAME, "Header name is empty or has invalid characters"),
        value: z.string().default(""),
      }),
    )
    .default([]),
  body: z.string().default(""),
  delay_ms: z
    .number()
    .int()
    .min(0, "Delay must be 0-60000 ms")
    .max(60000, "Delay must be 0-60000 ms")
    .default(0),
  enabled: z.boolean().default(true),
});

/** Check the request body; returns clean data or sends a 400 error. */
function readMock(req, res) {
  const result = mockInput.safeParse(req.body ?? {});
  if (!result.success) {
    const message = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    res.status(400).json({ error: message });
    return null;
  }
  const data = result.data;
  data.path = cleanPath(data.path);
  if (!data.name) data.name = `${data.method} ${data.path}`;
  return data;
}

/** Save, turning "duplicate method + path" into a friendly 409 error. Returns undefined on conflict. */
function saveOrConflict(res, save) {
  try {
    return save();
  } catch (err) {
    if (err instanceof Mock.DuplicateMockError) {
      res.status(409).json({ error: err.message });
      return undefined;
    }
    throw err;
  }
}

const router = express.Router();

router.get("/", (_req, res) => {
  res.json(Mock.list());
});

router.get("/:id", (req, res) => {
  const mock = Mock.findById(req.params.id);
  if (!mock) return res.status(404).json({ error: "Mock not found" });
  res.json(mock);
});

router.post("/", (req, res) => {
  const data = readMock(req, res);
  if (!data) return;
  const mock = saveOrConflict(res, () => Mock.create(data));
  if (mock) res.status(201).json(mock);
});

router.put("/:id", (req, res) => {
  const data = readMock(req, res);
  if (!data) return;
  const mock = saveOrConflict(res, () => Mock.update(req.params.id, data));
  if (mock === undefined) return; // 409 already sent
  if (mock === null) return res.status(404).json({ error: "Mock not found" });
  res.json(mock);
});

router.delete("/:id", (req, res) => {
  if (!Mock.remove(req.params.id)) return res.status(404).json({ error: "Mock not found" });
  res.status(204).end();
});

module.exports = router;
