// Headers / query parameters: an editor (for the mock form) and a read-only table (for history).
import { PlusIcon, Trash2Icon } from "lucide-react";

import type { Header } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";

export function KeyValueEditor({ value, onChange }: { value: Header[]; onChange: (value: Header[]) => void }) {
  const update = (index: number, change: Partial<Header>) =>
    onChange(value.map((item, i) => (i === index ? { ...item, ...change } : item)));

  return (
    <div className="space-y-2">
      {value.map((item, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            value={item.name}
            onChange={(e) => update(i, { name: e.target.value })}
            placeholder="Header name (e.g. Content-Type)"
            className="h-8 flex-[2] font-mono text-[13px]"
          />
          <Input
            value={item.value}
            onChange={(e) => update(i, { value: e.target.value })}
            placeholder="Value"
            className="h-8 flex-[3] font-mono text-[13px]"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onChange(value.filter((_, idx) => idx !== i))}
            aria-label="Remove header"
          >
            <Trash2Icon className="text-muted-foreground" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="xs" onClick={() => onChange([...value, { name: "", value: "" }])}>
        <PlusIcon />
        Add header
      </Button>
    </div>
  );
}

export function KeyValueTable({ items, empty }: { items: Header[]; empty: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground italic">{empty}</p>;
  return (
    <table className="w-full overflow-hidden rounded-md border text-[13px]">
      <tbody className="divide-y">
        {items.map((item, i) => (
          <tr key={i} className="align-top">
            <td className="w-[38%] bg-muted/50 px-3 py-1.5 font-mono break-all text-muted-foreground">{item.name}</td>
            <td className="px-3 py-1.5 font-mono break-all">{item.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
