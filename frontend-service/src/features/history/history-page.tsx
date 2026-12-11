// "History" page: every request the mocks received. Refreshes itself every 3 seconds.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { clearHistory, errorMessage, getHistory } from "@/api";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlays";
import { cn, queryString } from "@/lib/utils";

import { RequestDetail } from "./request-detail";

export function HistoryPage() {
  const queryClient = useQueryClient();
  const history = useQuery({ queryKey: ["history"], queryFn: getHistory, refetchInterval: 3000 });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const clear = useMutation({
    mutationFn: clearHistory,
    onSuccess: ({ deleted }) => {
      toast.success(`Deleted ${deleted} entries`);
      queryClient.invalidateQueries({ queryKey: ["history"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <>
      <PageHeader
        title="History"
        description="Every request sent to /mock/... (newest first). Click a row to see details or replay it."
        actions={
          <Button variant="outline" onClick={() => setConfirmClear(true)} disabled={!history.data?.length}>
            <Trash2Icon />
            Clear history
          </Button>
        }
      />

      <Card>
        {history.isLoading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
        {history.isError && <p className="p-6 text-sm text-destructive">{errorMessage(history.error)}</p>}
        {history.data?.length === 0 && (
          <EmptyState
            title="No requests yet"
            description="Call one of your mocks (e.g. open http://localhost:8000/mock/api/users) and it will show up here."
          />
        )}
        {!!history.data?.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Path</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Mock</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.data.map((log) => {
                  const query = queryString(log.query);
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedId(log.id)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelectedId(log.id))}
                      tabIndex={0}
                      className={cn(
                        "cursor-pointer border-l-2 transition-colors hover:bg-muted/50",
                        log.is_replay ? "border-l-replay" : "border-l-transparent",
                        log.id === selectedId && "bg-accent",
                      )}
                    >
                      <td className="px-4 py-3 font-mono text-[13px] whitespace-nowrap text-muted-foreground">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-3">
                        <MethodBadge method={log.method} />
                      </td>
                      <td className="px-4 py-3 font-mono break-all">
                        {log.path}
                        {query && <span className="text-muted-foreground">?{query}</span>}
                        {log.is_replay && (
                          <Badge className="ml-2 border-replay/30 bg-replay/10 font-sans text-replay">Replay</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge code={log.status_code} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[13px] whitespace-nowrap text-muted-foreground">{log.duration_ms} ms</td>
                      <td className="px-4 py-3 text-muted-foreground">{log.mock_name ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <RequestDetail id={selectedId} onSelect={setSelectedId} />

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear the whole history?"
        description="All recorded requests will be deleted. Your mocks are not affected."
        confirmLabel="Clear history"
        onConfirm={() => clear.mutate()}
      />
    </>
  );
}
