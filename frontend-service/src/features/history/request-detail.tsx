import { format } from "date-fns";
import {
  ArrowUpRightIcon,
  ClockIcon,
  Loader2Icon,
  RepeatIcon,
  Trash2Icon,
  UndoIcon,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useDeleteHistoryEntry, useHistoryEntry, useReplay } from "@/api/history";
import type { RequestLog } from "@/api/types";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { BodyViewer } from "@/components/body-viewer";
import { CopyButton } from "@/components/copy-button";
import { KeyValueTable } from "@/components/key-value";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { ConfirmDialog, SheetDescription, SheetTitle } from "@/components/ui/overlays";
import { buildCurl, formatDuration } from "@/lib/utils";

import { OutcomeBadge } from "./history-page";

export function RequestDetail({ logId, query }: { logId: string; query: string }) {
  const { data: log, isLoading, isError } = useHistoryEntry(logId);

  if (isLoading)
    return (
      <div className="space-y-4 p-6">
        <SheetTitle className="sr-only">Loading request</SheetTitle>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-64" />
      </div>
    );
  if (isError || !log)
    return (
      <>
        <SheetTitle className="sr-only">Request not found</SheetTitle>
        <EmptyState icon={<ClockIcon />} title="History entry not found" description="It may have been deleted." />
      </>
    );
  return <Detail log={log} query={query} />;
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
        {count !== undefined && <span className="ml-1.5 font-normal">({count})</span>}
      </h3>
      {children}
    </section>
  );
}

function Detail({ log, query }: { log: RequestLog; query: string }) {
  const navigate = useNavigate();
  const replay = useReplay();
  const remove = useDeleteHistoryEntry();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const req = log.request;
  const res = log.response;
  const resContentType = res.headers.find((h) => h.name.toLowerCase() === "content-type")?.value;
  const curl = buildCurl({
    method: req.method,
    url: req.full_url,
    headers: req.headers,
    body: req.body_encoding === "utf-8" ? req.body : undefined,
  });
  const pathParams = Object.entries(req.path_params).map(([name, value]) => ({ name, value }));

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="space-y-3 border-b p-6 pr-12">
        <SheetTitle className="flex items-center gap-3">
          <MethodBadge method={req.method} />
          <span className="truncate font-mono text-base font-semibold">{req.path}</span>
        </SheetTitle>
        <SheetDescription asChild>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <StatusBadge code={res.status_code} withText />
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="size-3.5" />
              {formatDuration(log.execution_time_ms)}
            </span>
            <span>{format(new Date(log.timestamp), "PPpp")}</span>
            <OutcomeBadge outcome={log.outcome} />
            {log.is_replay && (
              <Badge className="border-primary/30 bg-primary/10 text-primary">
                <RepeatIcon /> Replay
              </Badge>
            )}
          </div>
        </SheetDescription>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            size="sm"
            disabled={replay.isPending}
            onClick={() => replay.mutate(log.id, { onSuccess: (n) => navigate(`/history/${n.id}${query}`) })}
          >
            {replay.isPending ? <Loader2Icon className="animate-spin" /> : <RepeatIcon />}
            Replay request
          </Button>
          <CopyButton showLabel label="Copy as cURL" text={curl} toastMessage="cURL command copied" />
          {log.replayed_from && (
            <Button variant="outline" size="sm" asChild>
              <Link to={`/history/${log.replayed_from}${query}`}>
                <UndoIcon />
                View original
              </Link>
            </Button>
          )}
          {log.mock_id && (
            <Button variant="outline" size="sm" asChild>
              <Link to={`/mocks/${log.mock_id}`}>
                <ArrowUpRightIcon />
                Open mock
              </Link>
            </Button>
          )}
          <Button variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2Icon />
            Delete
          </Button>
        </div>
        {log.mock_name && (
          <p className="text-xs text-muted-foreground">
            Served by <span className="font-medium text-foreground">{log.mock_name}</span>
            {log.scenario_name && (
              <>
                {" "}using the <span className="font-medium text-foreground">{log.scenario_name}</span> response
              </>
            )}
          </p>
        )}
      </div>

      {/* Body */}
      <Tabs defaultValue="request" className="flex min-h-0 flex-1 flex-col">
        <div className="border-b px-6 py-3">
          <TabsList>
            <TabsTrigger value="request">Request</TabsTrigger>
            <TabsTrigger value="response">
              Response
              <StatusBadge code={res.status_code} className="ml-1 py-0" />
            </TabsTrigger>
          </TabsList>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TabsContent value="request" className="space-y-6 p-6">
            <Section title="Overview">
              <KeyValueTable
                items={[
                  { name: "URL", value: req.full_url },
                  { name: "Method", value: req.method },
                  { name: "Client", value: log.client_ip ?? "unknown" },
                  { name: "Received at", value: format(new Date(log.timestamp), "yyyy-MM-dd HH:mm:ss.SSS") },
                  { name: "Request ID", value: log.id },
                  ...(log.replayed_from ? [{ name: "Replay of", value: log.replayed_from }] : []),
                ]}
              />
            </Section>
            {pathParams.length > 0 && (
              <Section title="Path parameters" count={pathParams.length}>
                <KeyValueTable items={pathParams} />
              </Section>
            )}
            <Section title="Query parameters" count={req.query_params.length}>
              <KeyValueTable items={req.query_params} empty="No query parameters" />
            </Section>
            <Section title="Headers" count={req.headers.length}>
              <KeyValueTable items={req.headers} empty="No headers" />
            </Section>
            <Section title="Body">
              <BodyViewer
                body={req.body}
                contentType={req.content_type}
                encoding={req.body_encoding}
                size={req.body_size}
                truncated={req.body_truncated}
              />
            </Section>
          </TabsContent>
          <TabsContent value="response" className="space-y-6 p-6">
            <Section title="Status">
              <div className="flex items-center gap-3">
                <StatusBadge code={res.status_code} withText className="text-sm" />
                <span className="text-sm text-muted-foreground">
                  after {formatDuration(log.execution_time_ms)}
                </span>
              </div>
            </Section>
            <Section title="Headers" count={res.headers.length}>
              <KeyValueTable items={res.headers} empty="No headers" />
            </Section>
            <Section title="Body">
              <BodyViewer
                body={res.body}
                contentType={resContentType}
                encoding={res.body_encoding}
                size={res.body_size}
                truncated={res.body_truncated}
              />
            </Section>
          </TabsContent>
        </div>
      </Tabs>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this history entry?"
        description="This only removes it from the history; it does not affect any mock."
        onConfirm={() =>
          remove.mutate(log.id, { onSuccess: () => navigate(`/history${query}`) })
        }
      />
    </div>
  );
}
