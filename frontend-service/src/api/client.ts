import axios, { AxiosError } from "axios";

export const api = axios.create({ baseURL: "/api", timeout: 30_000 });

/** Extract a human-readable message from FastAPI error responses. */
export function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length) {
      return detail
        .map((d: { loc?: (string | number)[]; msg?: string }) => {
          const where = (d.loc ?? []).filter((p) => p !== "body").join(".");
          return where ? `${where}: ${d.msg}` : d.msg;
        })
        .join("; ");
    }
    if (error.code === "ERR_NETWORK") return "Cannot reach the backend. Is it running?";
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}
