// Colored labels for HTTP methods (GET, POST, ...) and status codes (200, 404, ...).
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const METHOD_COLORS: Record<string, string> = {
  GET: "text-emerald-700 bg-emerald-50 border-emerald-200",
  POST: "text-sky-700 bg-sky-50 border-sky-200",
  PUT: "text-amber-700 bg-amber-50 border-amber-200",
  PATCH: "text-violet-700 bg-violet-50 border-violet-200",
  DELETE: "text-rose-700 bg-rose-50 border-rose-200",
};

export function MethodBadge({ method }: { method: string }) {
  return (
    <Badge
      className={cn(
        "w-16 font-mono text-[11px] font-semibold",
        METHOD_COLORS[method] ?? "text-slate-700 bg-slate-50 border-slate-200",
      )}
    >
      {method}
    </Badge>
  );
}

function statusColor(code: number) {
  if (code >= 500) return "text-rose-700 bg-rose-50 border-rose-200";
  if (code >= 400) return "text-amber-700 bg-amber-50 border-amber-200";
  if (code >= 300) return "text-sky-700 bg-sky-50 border-sky-200";
  return "text-emerald-700 bg-emerald-50 border-emerald-200";
}

export function StatusBadge({ code }: { code: number }) {
  return <Badge className={cn("font-mono text-[11px] font-semibold", statusColor(code))}>{code}</Badge>;
}
