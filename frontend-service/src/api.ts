// Everything the UI needs from the backend: data types + one function per API call.
import axios from "axios";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

export interface Header {
  name: string;
  value: string;
}

/** What the user fills in for a mock. */
export interface MockInput {
  name: string;
  method: string;
  path: string;
  status_code: number;
  headers: Header[];
  body: string;
  delay_ms: number;
  enabled: boolean;
}

export interface Mock extends MockInput {
  id: string;
  created_at: string;
  updated_at: string;
}

/** One request in the history (the list leaves out headers and bodies). */
export interface LogSummary {
  id: string;
  timestamp: string;
  mock_id: string | null;
  mock_name: string | null;
  is_replay: boolean;
  replay_of: string | null;
  method: string;
  path: string;
  query: Header[];
  status_code: number;
  duration_ms: number;
}

export interface LogEntry extends LogSummary {
  headers: Header[];
  body: string;
  response_headers: Header[];
  response_body: string;
}

const api = axios.create({ baseURL: "/api" });

// ---- Mocks ----
export const getMocks = async () => (await api.get<Mock[]>("/mocks")).data;
export const createMock = async (data: MockInput) => (await api.post<Mock>("/mocks", data)).data;
export const updateMock = async (id: string, data: MockInput) => (await api.put<Mock>(`/mocks/${id}`, data)).data;
export const deleteMock = async (id: string) => {
  await api.delete(`/mocks/${id}`);
};

// ---- History ----
export const getHistory = async () => (await api.get<LogSummary[]>("/history")).data;
export const getHistoryEntry = async (id: string) => (await api.get<LogEntry>(`/history/${id}`)).data;
export const replayRequest = async (id: string) => (await api.post<LogEntry>(`/history/${id}/replay`)).data;
export const clearHistory = async () => (await api.delete<{ deleted: number }>("/history")).data;

/** Only the fields that can be edited (drops id and dates). */
export function toInput(mock: Mock): MockInput {
  const { name, method, path, status_code, headers, body, delay_ms, enabled } = mock;
  return { name, method, path, status_code, headers, body, delay_ms, enabled };
}

/** A readable message from a failed API call. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { error?: string } | undefined)?.error;
    if (message) return message;
    if (!error.response) return "Cannot reach the backend. Is it running?";
  }
  return error instanceof Error ? error.message : String(error);
}
