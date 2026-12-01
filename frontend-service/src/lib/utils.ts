import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Base URL that mock endpoints are served from, e.g. http://localhost:8080/mock */
export const MOCK_BASE_URL = `${window.location.origin}/mock`;

export function mockUrl(path: string) {
  return `${MOCK_BASE_URL}${path === "/" ? "" : path}`;
}

/** Turn "/users/:id" into "/users/1" so it can be called directly. */
export function samplePath(path: string) {
  return path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, "1");
}

export function tryFormatJson(text: string): string | null {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return null;
  }
}

export function looksLikeJson(text: string) {
  const t = text.trim();
  return (t.startsWith("{") || t.startsWith("[")) && tryFormatJson(t) !== null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDuration(ms: number) {
  if (ms < 1) return `${ms.toFixed(2)} ms`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts (e.g. http on a LAN IP).
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  }
}

const SKIP_CURL_HEADERS = new Set(["host", "content-length", "connection", "accept-encoding"]);

export function buildCurl(opts: {
  method: string;
  url: string;
  headers?: { name: string; value: string }[];
  body?: string;
}) {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const parts = [`curl -i -X ${opts.method} ${q(opts.url)}`];
  for (const h of opts.headers ?? []) {
    if (!SKIP_CURL_HEADERS.has(h.name.toLowerCase())) parts.push(`-H ${q(`${h.name}: ${h.value}`)}`);
  }
  if (opts.body) parts.push(`--data-raw ${q(opts.body)}`);
  return parts.join(" \\\n  ");
}
