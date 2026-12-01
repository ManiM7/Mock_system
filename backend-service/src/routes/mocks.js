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

/** Save, turning "duplicate method + path" into a friendly 409 error. */
async function saveOrConflict(res, save, data) {
  try {
    return await save();
  } catch (err) {
    if (err.code === 11000) {
      res.status(409).json({ error: `A mock for ${data.method} ${data.path} already exists` });
      return null;
    }
    throw err;
  }
}

const router = express.Router();

router.get("/", async (_req, res) => {
  res.json(await Mock.find().sort({ created_at: -1 }));
});

router.get("/:id", async (req, res) => {
  const mock = await Mock.findById(req.params.id);
  if (!mock) return res.status(404).json({ error: "Mock not found" });
  res.json(mock);
});

router.post("/", async (req, res) => {
  const data = readMock(req, res);
  if (!data) return;
  const mock = await saveOrConflict(res, () => Mock.create(data), data);
  if (mock) res.status(201).json(mock);
});

router.put("/:id", async (req, res) => {
  const data = readMock(req, res);
  if (!data) return;
  const save = () => Mock.findByIdAndUpdate(req.params.id, data, { returnDocument: "after" });
  const mock = await saveOrConflict(res, save, data);
  if (mock === null && !res.headersSent) return res.status(404).json({ error: "Mock not found" });
  if (mock) res.json(mock);
});

router.delete("/:id", async (req, res) => {
  const mock = await Mock.findByIdAndDelete(req.params.id);
  if (!mock) return res.status(404).json({ error: "Mock not found" });
  res.status(204).end();
});

module.exports = router;
