import { type ClassValue, clsx } from "clsx";
import { toast } from "sonner";
import { twMerge } from "tailwind-merge";

import type { Header } from "@/api";

/** Combine Tailwind class names. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Full URL to call a mock, e.g. http://localhost:5173/mock/api/users */
export function mockUrl(path: string) {
  return `${window.location.origin}/mock${path === "/" ? "" : path}`;
}

/** Show JSON nicely indented; other text is shown as it is. */
export function formatBody(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** [{name: "page", value: "2"}] -> "page=2" */
export function queryString(query: Header[]) {
  return query.map((q) => `${encodeURIComponent(q.name)}=${encodeURIComponent(q.value)}`).join("&");
}

export async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Could not copy");
  }
}
