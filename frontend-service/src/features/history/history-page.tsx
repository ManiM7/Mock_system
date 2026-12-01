import { format, formatDistanceToNow } from "date-fns";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  HistoryIcon,
  Loader2Icon,
  RefreshCwIcon,
  RepeatIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import { useClearHistory, useHistory, useReplay } from "@/api/history";
import { useMock } from "@/api/mocks";
import { HTTP_METHODS, type HistoryFilters, type Outcome, type RequestLogSummary } from "@/api/types";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input, Label, Switch } from "@/components/ui/form-controls";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/misc";
import { ConfirmDialog, Sheet, SheetContent, Tooltip } from "@/components/ui/overlays";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounced } from "@/hooks/use-debounced";
import { cn, formatDuration } from "@/lib/utils";

import { RequestDetail } from "./request-detail";

const ALL = "all";
const PAGE_SIZE = 25;

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  if (outcome === "matched") return null;
  return (
    <Badge className="border-dashed text-[10px] text-muted-foreground uppercase">
      {outcome === "no_match" ? "no mock" : "disabled"}
    </Badge>
  );
}

export function HistoryPage() {
  const { logId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(params.get("search") ?? "");
  const search = useDebounced(searchInput, 250);
  const [live, setLive] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const clear = useClearHistory();

  const get = (k: string) => params.get(k) ?? ALL;
  const page = Number(params.get("page") ?? "1") || 1;
  const mockId = params.get("mock_id") ?? undefined;
  const { data: filterMock } = useMock(mockId);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === ALL || value === "") next.delete(key);
    else next.set(key, value);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: true });
  };

  const filters: HistoryFilters = {
    page,
    size: PAGE_SIZE,
    search: search || undefined,
    method: get("method") === ALL ? undefined : get("method"),
    status_class: get("status") === ALL ? undefined : Number(get("status")),
    outcome: get("outcome") === ALL ? undefined : (get("outcome") as Outcome),
    is_replay: get("type") === ALL ? undefined : get("type") === "replay",
    mock_id: mockId,
  };
  const { data, isLoading, isError, isFetching, refetch } = useHistory(filters, live && !logId);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const query = params.toString() ? `?${params.toString()}` : "";
  const hasFilters = Boolean(search || mockId || ["method", "status", "outcome", "type"].some((k) => params.get(k)));

  return (
    <>
      <PageHeader
        title="Request history"
        description="Every request received by the mock server, newest first. Click a row to inspect it."
        actions={
          <>
            <Label className="mr-2 cursor-pointer font-normal">
              <Switch checked={live} onCheckedChange={setLive} />
              Live
              {live && <span className="size-1.5 animate-pulse rounded-full bg-success" />}
            </Label>
            <Tooltip content="Refresh">
              <Button variant="outline" size="icon" onClick={() => refetch()} aria-label="Refresh">
                <RefreshCwIcon className={cn(isFetching && "animate-spin")} />
              </Button>
            </Tooltip>
            <Button variant="outline" onClick={() => setConfirmClear(true)} disabled={!data?.total}>
              <Trash2Icon />
              Clear all
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search path or mock name"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setParam("search", e.target.value);
            }}
            className="pl-9"
            aria-label="Search history"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <FilterSelect label="Method" value={get("method")} onChange={(v) => setParam("method", v)}
            options={[[ALL, "All methods"], ...HTTP_METHODS.map((m) => [m, m] as [string, string])]} />
          <FilterSelect label="Status" value={get("status")} onChange={(v) => setParam("status", v)}
            options={[[ALL, "Any status"], ["2", "2xx Success"], ["3", "3xx Redirect"], ["4", "4xx Client error"], ["5", "5xx Server error"]]} />
          <FilterSelect label="Outcome" value={get("outcome")} onChange={(v) => setParam("outcome", v)}
            options={[[ALL, "Any outcome"], ["matched", "Matched a mock"], ["no_match", "No mock found"], ["disabled", "Mock disabled"]]} />
          <FilterSelect label="Type" value={get("type")} onChange={(v) => setParam("type", v)}
            options={[[ALL, "Originals & replays"], ["original", "Originals only"], ["replay", "Replays only"]]} />
        </div>
        {mockId && (
          <Badge className="h-8 gap-1.5 bg-accent px-2.5 text-[13px]">
            Mock: {filterMock?.name ?? "…"}
            <button onClick={() => setParam("mock_id", null)} className="cursor-pointer" aria-label="Remove mock filter">
              <XIcon className="size-3.5" />
            </button>
          </Badge>
        )}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="my-2 h-9" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState icon={<HistoryIcon />} title="Couldn't load history"
            action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>} />
        ) : !data?.items.length ? (
          <EmptyState
            icon={<HistoryIcon />}
            title={hasFilters ? "No requests match your filters" : "No requests yet"}
            description={
              hasFilters ? undefined : (
                <>
                  Call any mock, e.g. <code className="font-mono">curl {window.location.origin}/mock/api/users</code>,
                  and it will show up here.
                </>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="w-40 px-4 py-2.5">Time</th>
                  <th className="px-2 py-2.5">Request</th>
                  <th className="w-24 px-2 py-2.5">Status</th>
                  <th className="w-24 px-2 py-2.5 text-right">Duration</th>
                  <th className="w-28 px-4 py-2.5 text-right">Replay</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.items.map((item) => (
                  <HistoryRow
                    key={item.id}
                    item={item}
                    selected={item.id === logId}
                    onOpen={() => navigate(`/history/${item.id}${query}`)}
                    onReplayed={(newId) => navigate(`/history/${newId}${query}`)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!!data?.total && (
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data.total)} of {data.total}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-xs" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))} aria-label="Previous page">
                <ChevronLeftIcon />
              </Button>
              <span>Page {page} of {totalPages}</span>
              <Button variant="ghost" size="icon-xs" disabled={page >= totalPages} onClick={() => setParam("page", String(page + 1))} aria-label="Next page">
                <ChevronRightIcon />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Sheet open={!!logId} onOpenChange={(o) => !o && navigate(`/history${query}`)}>
        <SheetContent aria-describedby={undefined}>
          {logId && <RequestDetail logId={logId} query={query} />}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Clear all request history?"
        description={`This permanently deletes all ${data?.total ?? ""} recorded requests. Mocks are not affected.`}
        confirmLabel="Clear history"
        onConfirm={() => clear.mutate()}
      />
    </>
  );
}

function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("w-40", value !== ALL && "border-primary/50 bg-accent")} aria-label={`Filter by ${label}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>{l}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function HistoryRow({ item, selected, onOpen, onReplayed }: {
  item: RequestLogSummary;
  selected: boolean;
  onOpen: () => void;
  onReplayed: (newId: string) => void;
}) {
  const replay = useReplay();
  const ts = new Date(item.timestamp);
  return (
    <tr
      onClick={onOpen}
      className={cn("cursor-pointer hover:bg-muted/40", selected && "bg-accent/60 hover:bg-accent/60")}
    >
      <td className="px-4 py-2.5 whitespace-nowrap">
        <Tooltip content={formatDistanceToNow(ts, { addSuffix: true })}>
          <span className="font-mono text-[12px]">
            <span className="text-muted-foreground">{format(ts, "MMM d")}</span> {format(ts, "HH:mm:ss.SSS")}
          </span>
        </Tooltip>
      </td>
      <td className="px-2 py-2.5">
        <div className="flex items-center gap-3">
          <MethodBadge method={item.method} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-mono text-[13px]">
                {item.path}
                {item.query_string && <span className="text-muted-foreground">?{item.query_string}</span>}
              </span>
              {item.is_replay && (
                <Badge className="border-primary/30 bg-primary/10 text-[10px] text-primary uppercase">
                  <RepeatIcon /> replay
                </Badge>
              )}
              <OutcomeBadge outcome={item.outcome} />
            </div>
            {item.mock_name && (
              <div className="truncate text-xs text-muted-foreground">
                {item.mock_name}
                {item.scenario_name && ` · ${item.scenario_name}`}
              </div>
            )}
          </div>
        </div>
      </td>
      <td className="px-2 py-2.5">
        <StatusBadge code={item.status_code} />
      </td>
      <td className="px-2 py-2.5 text-right font-mono text-[12px] text-muted-foreground whitespace-nowrap">
        {formatDuration(item.execution_time_ms)}
      </td>
      <td className="px-4 py-2.5 text-right">
        <Button
          variant="outline"
          size="xs"
          disabled={replay.isPending}
          onClick={(e) => {
            e.stopPropagation();
            replay.mutate(item.id, { onSuccess: (log) => onReplayed(log.id) });
          }}
        >
          {replay.isPending ? <Loader2Icon className="animate-spin" /> : <RepeatIcon />}
          Replay
        </Button>
      </td>
    </tr>
  );
}
