// Colored labels for HTTP methods (GET, POST, ...) and status codes (200, 404, ...).
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const METHOD_COLORS: Record<string, string> = {
  GET: "text-emerald-800 bg-emerald-50 border-emerald-200",
  POST: "text-sky-800 bg-sky-50 border-sky-200",
  PUT: "text-amber-800 bg-amber-50 border-amber-200",
  PATCH: "text-violet-800 bg-violet-50 border-violet-200",
  DELETE: "text-rose-800 bg-rose-50 border-rose-200",
};

export function MethodBadge({ method }: { method: string }) {
  return (
    <Badge
      className={cn(
        "w-16 font-mono text-[11px] font-semibold tracking-wide",
        METHOD_COLORS[method] ?? "text-slate-700 bg-slate-50 border-slate-200",
      )}
    >
      {method}
    </Badge>
  );
}

/** The short reason phrase HTTP gives each common status code. */
const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved",
  302: "Found",
  304: "Not Modified",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Not Allowed",
  409: "Conflict",
  422: "Unprocessable",
  429: "Too Many",
  500: "Server Error",
  502: "Bad Gateway",
  503: "Unavailable",
  504: "Timeout",
};

function statusColor(code: number) {
  if (code >= 500) return "text-rose-800 bg-rose-50 border-rose-200";
  if (code >= 400) return "text-amber-800 bg-amber-50 border-amber-200";
  if (code >= 300) return "text-sky-800 bg-sky-50 border-sky-200";
  return "text-emerald-800 bg-emerald-50 border-emerald-200";
}

export function StatusBadge({ code }: { code: number }) {
  const text = STATUS_TEXT[code];
  return (
    <Badge className={cn("gap-1.5 text-[11px]", statusColor(code))} title={text ? `${code} ${text}` : String(code)}>
      <span className="font-mono font-semibold">{code}</span>
      {text && <span className="font-medium opacity-80">{text}</span>}
    </Badge>
  );
}
