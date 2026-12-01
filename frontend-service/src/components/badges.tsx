import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const METHOD_STYLES: Record<string, string> = {
  GET: "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-500/10 dark:border-emerald-500/25",
  POST: "text-sky-700 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-500/10 dark:border-sky-500/25",
  PUT: "text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-500/10 dark:border-amber-500/25",
  PATCH:
    "text-violet-700 bg-violet-50 border-violet-200 dark:text-violet-300 dark:bg-violet-500/10 dark:border-violet-500/25",
  DELETE: "text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-500/10 dark:border-rose-500/25",
};
const METHOD_FALLBACK =
  "text-slate-700 bg-slate-50 border-slate-200 dark:text-slate-300 dark:bg-slate-500/10 dark:border-slate-500/25";

export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <Badge
      className={cn(
        "w-[4.25rem] justify-center font-mono text-[11px] font-semibold tracking-wide",
        METHOD_STYLES[method] ?? METHOD_FALLBACK,
        className,
      )}
    >
      {method}
    </Badge>
  );
}

export function statusTone(code: number) {
  if (code >= 500) return "text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-500/10 dark:border-rose-500/25";
  if (code >= 400)
    return "text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-500/10 dark:border-amber-500/25";
  if (code >= 300) return "text-sky-700 bg-sky-50 border-sky-200 dark:text-sky-300 dark:bg-sky-500/10 dark:border-sky-500/25";
  return "text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-500/10 dark:border-emerald-500/25";
}

export const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved Permanently",
  302: "Found",
  304: "Not Modified",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

export function StatusBadge({ code, withText, className }: { code: number; withText?: boolean; className?: string }) {
  return (
    <Badge className={cn("font-mono text-[11px] font-semibold", statusTone(code), className)}>
      {code}
      {withText && STATUS_TEXT[code] && <span className="font-sans font-medium">{STATUS_TEXT[code]}</span>}
    </Badge>
  );
}
