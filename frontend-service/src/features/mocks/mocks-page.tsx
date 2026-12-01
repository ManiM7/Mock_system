import { formatDistanceToNow } from "date-fns";
import {
  CopyIcon,
  CopyPlusIcon,
  HistoryIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  ServerIcon,
  TerminalIcon,
  TimerIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import {
  useDeleteMock,
  useDuplicateMock,
  useMocks,
  useSetActiveScenario,
  useToggleMock,
} from "@/api/mocks";
import { HTTP_METHODS, type Mock } from "@/api/types";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/form-controls";
import { Card, EmptyState, Skeleton } from "@/components/ui/misc";
import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlays";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounced } from "@/hooks/use-debounced";
import { buildCurl, copyText, formatDuration, MOCK_BASE_URL, mockUrl, samplePath } from "@/lib/utils";

import { TryItDialog } from "./try-it-dialog";

const ALL = "all";

export function MocksPage() {
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState(ALL);
  const [enabled, setEnabled] = useState(ALL);
  const debouncedSearch = useDebounced(search, 250);

  const { data: mocks, isLoading, isError, refetch } = useMocks({
    search: debouncedSearch || undefined,
    method: method === ALL ? undefined : method,
    enabled: enabled === ALL ? undefined : enabled === "enabled",
  });

  const filtered = !!debouncedSearch || method !== ALL || enabled !== ALL;

  return (
    <>
      <PageHeader
        title="Mock APIs"
        description={
          <>
            Every mock is served under <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{MOCK_BASE_URL}</code>
          </>
        }
        actions={
          <Button asChild>
            <Link to="/mocks/new">
              <PlusIcon />
              New mock
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, path or description"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            aria-label="Search mocks"
          />
        </div>
        <div className="flex gap-2">
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger className="w-36" aria-label="Filter by method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All methods</SelectItem>
              {HTTP_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={enabled} onValueChange={setEnabled}>
            <SelectTrigger className="w-36" aria-label="Filter by state">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Any state</SelectItem>
              <SelectItem value="enabled">Enabled</SelectItem>
              <SelectItem value="disabled">Disabled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-px p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="my-2 h-10" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            icon={<ServerIcon />}
            title="Couldn't load mocks"
            description="The backend did not respond. Check that it is running."
            action={<Button variant="outline" onClick={() => refetch()}>Try again</Button>}
          />
        ) : !mocks?.length ? (
          filtered ? (
            <EmptyState icon={<SearchIcon />} title="No mocks match your filters" />
          ) : (
            <EmptyState
              icon={<ServerIcon />}
              title="No mock APIs yet"
              description="Create your first mock: choose a method and path, then define the response it should return."
              action={
                <Button asChild>
                  <Link to="/mocks/new">
                    <PlusIcon />
                    Create a mock
                  </Link>
                </Button>
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="w-16 px-4 py-2.5">On</th>
                  <th className="px-2 py-2.5">Endpoint</th>
                  <th className="w-64 px-2 py-2.5">Active response</th>
                  <th className="w-24 px-2 py-2.5">Delay</th>
                  <th className="w-32 px-2 py-2.5">Updated</th>
                  <th className="w-32 px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {mocks.map((mock) => (
                  <MockRow key={mock.id} mock={mock} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {!!mocks?.length && (
        <p className="mt-3 text-xs text-muted-foreground">
          {mocks.length} mock{mocks.length === 1 ? "" : "s"} · {mocks.filter((m) => m.enabled).length} enabled
        </p>
      )}
    </>
  );
}

function MockRow({ mock }: { mock: Mock }) {
  const navigate = useNavigate();
  const toggle = useToggleMock();
  const setActive = useSetActiveScenario();
  const duplicate = useDuplicateMock();
  const remove = useDeleteMock();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tryIt, setTryIt] = useState(false);

  const active = mock.scenarios.find((s) => s.id === mock.active_scenario_id) ?? mock.scenarios[0];
  const url = mockUrl(samplePath(mock.path));

  return (
    <tr className={mock.enabled ? "hover:bg-muted/30" : "bg-muted/20 hover:bg-muted/40"}>
      <td className="px-4 py-3">
        <Switch
          checked={mock.enabled}
          onCheckedChange={(enabled) => toggle.mutate({ id: mock.id, enabled })}
          aria-label={mock.enabled ? "Disable mock" : "Enable mock"}
        />
      </td>
      <td className="px-2 py-3">
        <Link to={`/mocks/${mock.id}`} className="group flex items-center gap-3">
          <MethodBadge method={mock.method} />
          <div className="min-w-0">
            <div
              className={`truncate font-mono text-[13px] font-medium group-hover:text-primary ${mock.enabled ? "" : "text-muted-foreground line-through decoration-muted-foreground/40"}`}
            >
              {mock.path}
            </div>
            <div className="truncate text-xs text-muted-foreground">{mock.name}</div>
          </div>
        </Link>
      </td>
      <td className="px-2 py-3">
        {mock.scenarios.length > 1 ? (
          <Select
            value={active.id}
            onValueChange={(scenarioId) => setActive.mutate({ id: mock.id, scenarioId })}
          >
            <SelectTrigger size="sm" className="w-full max-w-60" aria-label="Active scenario">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {mock.scenarios.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  <StatusBadge code={s.status_code} />
                  <span className="truncate">{s.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="flex items-center gap-2 px-1">
            <StatusBadge code={active.status_code} />
            <span className="truncate text-[13px]">{active.name}</span>
          </div>
        )}
      </td>
      <td className="px-2 py-3 text-[13px] text-muted-foreground">
        {active.delay_ms > 0 ? (
          <span className="inline-flex items-center gap-1 text-foreground">
            <TimerIcon className="size-3.5 text-warning" />
            {formatDuration(active.delay_ms)}
          </span>
        ) : (
          "none"
        )}
      </td>
      <td className="px-2 py-3 text-[13px] text-muted-foreground">
        {formatDistanceToNow(new Date(mock.updated_at), { addSuffix: true })}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center justify-end gap-0.5">
          <Tooltip content="Send a test request">
            <Button variant="ghost" size="icon-xs" onClick={() => setTryIt(true)} aria-label="Send a test request">
              <SendIcon />
            </Button>
          </Tooltip>
          <CopyButton text={url} label="Copy URL" toastMessage="Mock URL copied" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label="More actions">
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate(`/mocks/${mock.id}`)}>
                <PencilIcon />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => duplicate.mutate(mock.id)}>
                <CopyPlusIcon />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate(`/history?mock_id=${mock.id}`)}>
                <HistoryIcon />
                View requests
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async () => {
                  await copyText(buildCurl({ method: mock.method, url }));
                  toast.success("cURL command copied");
                }}
              >
                <TerminalIcon />
                Copy as cURL
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async () => {
                  await copyText(url);
                  toast.success("Mock URL copied");
                }}
              >
                <CopyIcon />
                Copy URL
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Delete this mock?"
          description={
            <>
              <span className="font-mono">
                {mock.method} {mock.path}
              </span>{" "}
              will stop responding. Its request history is kept.
            </>
          }
          onConfirm={() => remove.mutate(mock.id)}
        />
        {tryIt && <TryItDialog mock={mock} open={tryIt} onOpenChange={setTryIt} />}
      </td>
    </tr>
  );
}
