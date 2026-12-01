import { z } from "zod";

import { HTTP_METHODS, type MockInput, type Scenario } from "@/api/types";

const keyValue = z.object({ name: z.string(), value: z.string() });

export const scenarioSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Give this response a name").max(100),
  status_code: z
    .number({ error: "Enter a status code" })
    .int()
    .min(200, "Use a code between 200 and 599")
    .max(599, "Use a code between 200 and 599"),
  headers: z.array(keyValue),
  body: z.string(),
  delay_ms: z
    .number({ error: "Enter a delay in ms (0 for none)" })
    .int()
    .min(0, "Delay can't be negative")
    .max(60000, "Maximum delay is 60000 ms"),
});

export const mockSchema = z.object({
  name: z.string().max(120),
  description: z.string().max(1000),
  method: z.enum(HTTP_METHODS),
  path: z
    .string()
    .trim()
    .min(1, "Path is required")
    .regex(/^[^\s?#]*$/, "Only the path: no spaces, query string (?) or fragment (#)")
    .refine(
      (p) => p.split("/").every((seg) => !seg.startsWith(":") || /^:[A-Za-z_][A-Za-z0-9_]*$/.test(seg)),
      "Path parameters look like :id or :userId",
    ),
  enabled: z.boolean(),
  scenarios: z.array(scenarioSchema).min(1, "Add at least one response"),
  active_scenario_id: z.string().nullable(),
});

export type MockFormValues = z.infer<typeof mockSchema>;

export const newScenarioId = () => Math.random().toString(36).slice(2, 10);

const JSON_HEADER = [{ name: "Content-Type", value: "application/json" }];

export const SCENARIO_PRESETS: { label: string; make: () => Omit<Scenario, "id"> }[] = [
  { label: "200 Success", make: () => ({ name: "Success", status_code: 200, headers: JSON_HEADER, body: '{\n  "message": "OK"\n}', delay_ms: 0 }) },
  { label: "201 Created", make: () => ({ name: "Created", status_code: 201, headers: JSON_HEADER, body: '{\n  "id": 1\n}', delay_ms: 0 }) },
  { label: "204 No content", make: () => ({ name: "No content", status_code: 204, headers: [], body: "", delay_ms: 0 }) },
  { label: "400 Bad request", make: () => ({ name: "Bad request", status_code: 400, headers: JSON_HEADER, body: '{\n  "error": "Invalid request"\n}', delay_ms: 0 }) },
  { label: "401 Unauthorized", make: () => ({ name: "Unauthorized", status_code: 401, headers: JSON_HEADER, body: '{\n  "error": "Unauthorized"\n}', delay_ms: 0 }) },
  { label: "404 Not found", make: () => ({ name: "Not found", status_code: 404, headers: JSON_HEADER, body: '{\n  "error": "Not found"\n}', delay_ms: 0 }) },
  { label: "429 Rate limited", make: () => ({ name: "Rate limited", status_code: 429, headers: [...JSON_HEADER, { name: "Retry-After", value: "30" }], body: '{\n  "error": "Too many requests"\n}', delay_ms: 0 }) },
  { label: "500 Server error", make: () => ({ name: "Server error", status_code: 500, headers: JSON_HEADER, body: '{\n  "error": "Internal server error"\n}', delay_ms: 0 }) },
  { label: "504 Timeout (slow)", make: () => ({ name: "Gateway timeout", status_code: 504, headers: JSON_HEADER, body: '{\n  "error": "Upstream timed out"\n}', delay_ms: 5000 }) },
];

export function defaultMockValues(): MockFormValues {
  const id = newScenarioId();
  return {
    name: "",
    description: "",
    method: "GET",
    path: "/",
    enabled: true,
    scenarios: [
      { id, name: "Success", status_code: 200, headers: JSON_HEADER, body: '{\n  "message": "Hello from the mock"\n}', delay_ms: 0 },
    ],
    active_scenario_id: id,
  };
}

export function toPayload(values: MockFormValues): MockInput {
  const path = "/" + values.path.trim().split("/").filter(Boolean).join("/");
  return {
    ...values,
    path,
    name: values.name.trim(),
    scenarios: values.scenarios.map((s) => ({
      ...s,
      name: s.name.trim(),
      headers: s.headers.filter((h) => h.name.trim()).map((h) => ({ name: h.name.trim(), value: h.value })),
    })),
  };
}
