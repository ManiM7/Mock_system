import { PlusIcon, Trash2Icon } from "lucide-react";

import type { KeyValue } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { cn } from "@/lib/utils";

const COMMON_HEADERS = [
  "Content-Type",
  "Cache-Control",
  "Location",
  "Set-Cookie",
  "Retry-After",
  "Access-Control-Allow-Origin",
  "WWW-Authenticate",
  "ETag",
];

export function KeyValueEditor({
  value,
  onChange,
  namePlaceholder = "Header name",
  valuePlaceholder = "Value",
  addLabel = "Add header",
}: {
  value: KeyValue[];
  onChange: (value: KeyValue[]) => void;
  namePlaceholder?: string;
  valuePlaceholder?: string;
  addLabel?: string;
}) {
  const update = (i: number, patch: Partial<KeyValue>) =>
    onChange(value.map((kv, idx) => (idx === i ? { ...kv, ...patch } : kv)));

  return (
    <div className="space-y-2">
      <datalist id="common-headers">
        {COMMON_HEADERS.map((h) => (
          <option key={h} value={h} />
        ))}
      </datalist>
      {value.map((kv, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={kv.name}
            onChange={(e) => update(i, { name: e.target.value })}
            placeholder={namePlaceholder}
            list="common-headers"
            className="h-8 flex-[2] font-mono text-[13px]"
            aria-label={`${namePlaceholder} ${i + 1}`}
          />
          <Input
            value={kv.value}
            onChange={(e) => update(i, { value: e.target.value })}
            placeholder={valuePlaceholder}
            className="h-8 flex-[3] font-mono text-[13px]"
            aria-label={`${valuePlaceholder} ${i + 1}`}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onChange(value.filter((_, idx) => idx !== i))}
            aria-label="Remove"
          >
            <Trash2Icon className="text-muted-foreground" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="xs" onClick={() => onChange([...value, { name: "", value: "" }])}>
        <PlusIcon />
        {addLabel}
      </Button>
    </div>
  );
}

export function KeyValueTable({
  items,
  empty = "None",
  className,
}: {
  items: KeyValue[];
  empty?: string;
  className?: string;
}) {
  if (!items.length) return <p className="text-sm text-muted-foreground italic">{empty}</p>;
  return (
    <div className={cn("overflow-hidden rounded-md border", className)}>
      <table className="w-full text-[13px]">
        <tbody className="divide-y">
          {items.map((kv, i) => (
            <tr key={i} className="align-top">
              <td className="w-[38%] bg-muted/40 px-3 py-1.5 font-mono font-medium break-all text-muted-foreground">
                {kv.name}
              </td>
              <td className="px-3 py-1.5 font-mono break-all">{kv.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
