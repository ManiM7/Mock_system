// Side panel with everything about one recorded request, plus the Replay button.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCwIcon } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorMessage, getHistoryEntry, replayRequest } from "@/api";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { KeyValueTable } from "@/components/key-value";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/overlays";
import { formatBody, queryString } from "@/lib/utils";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Body({ text }: { text: string }) {
  if (!text) return <p className="text-sm text-muted-foreground italic">Empty body</p>;
  return (
    <pre className="max-h-80 overflow-auto rounded-md border bg-muted/50 p-3 font-mono text-[13px] whitespace-pre-wrap break-all">
      {formatBody(text)}
    </pre>
  );
}

export function RequestDetail({ id, onSelect }: { id: string | null; onSelect: (id: string | null) => void }) {
  const queryClient = useQueryClient();
  const entry = useQuery({ queryKey: ["history", id], queryFn: () => getHistoryEntry(id!), enabled: id !== null });

  const replay = useMutation({
    mutationFn: () => replayRequest(id!),
    onSuccess: (newEntry) => {
      toast.success(`Replayed: got ${newEntry.status_code} in ${newEntry.duration_ms} ms`);
      queryClient.invalidateQueries({ queryKey: ["history"] });
      onSelect(newEntry.id); // show the new entry
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const log = entry.data;
  const query = log ? queryString(log.query) : "";

  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onSelect(null)}>
      <SheetContent>
        <div className="border-b p-6 pr-12">
          <SheetTitle className="text-lg font-semibold">Request details</SheetTitle>
          <SheetDescription className="text-sm text-muted-foreground">
            {log ? new Date(log.timestamp).toLocaleString() : "Loading…"}
          </SheetDescription>
        </div>

        {entry.isError && <p className="p-6 text-sm text-destructive">{errorMessage(entry.error)}</p>}

        {log && (
          <div className="space-y-6 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <MethodBadge method={log.method} />
              <span className="font-mono text-sm break-all">
                {log.path}
                {query && `?${query}`}
              </span>
              <StatusBadge code={log.status_code} />
              <span className="text-sm text-muted-foreground">{log.duration_ms} ms</span>
              {log.is_replay && <Badge className="border-replay/30 bg-replay/10 text-replay">Replay</Badge>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => replay.mutate()} disabled={replay.isPending}>
                <RotateCwIcon />
                {replay.isPending ? "Replaying…" : "Replay this request"}
              </Button>
              {log.replay_of && (
                <Button variant="outline" onClick={() => onSelect(log.replay_of)}>
                  View original
                </Button>
              )}
            </div>

            <p className="text-sm text-muted-foreground">
              Mock: {log.mock_name ?? <span className="italic">none matched</span>}
            </p>

            <h2 className="border-b-2 border-foreground/80 pb-1 text-base font-semibold">Request</h2>
            <Section title="Query parameters">
              <KeyValueTable items={log.query} empty="No query parameters" />
            </Section>
            <Section title="Headers">
              <KeyValueTable items={log.headers} empty="No headers" />
            </Section>
            <Section title="Body">
              <Body text={log.body} />
            </Section>

            <h2 className="border-b-2 border-foreground/80 pb-1 text-base font-semibold">Response</h2>
            <Section title="Status">
              <StatusBadge code={log.status_code} />
            </Section>
            <Section title="Headers">
              <KeyValueTable items={log.response_headers} empty="No headers" />
            </Section>
            <Section title="Body">
              <Body text={log.response_body} />
            </Section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
