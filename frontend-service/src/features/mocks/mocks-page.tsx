// "Mock APIs" page: list of mocks with enable/disable, edit, delete and copy URL.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CopyIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { deleteMock, errorMessage, getMocks, type Mock, toInput, updateMock } from "@/api";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form-controls";
import { Card, EmptyState } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/overlays";
import { copyToClipboard, mockUrl } from "@/lib/utils";

import { MockForm } from "./mock-form";

export function MocksPage() {
  const queryClient = useQueryClient();
  const mocks = useQuery({ queryKey: ["mocks"], queryFn: getMocks });

  // Which mock is open in the form ("new" = empty form), and which one is being deleted.
  const [editing, setEditing] = useState<Mock | "new" | null>(null);
  const [deleting, setDeleting] = useState<Mock | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["mocks"] });

  const toggle = useMutation({
    mutationFn: (mock: Mock) => updateMock(mock.id, { ...toInput(mock), enabled: !mock.enabled }),
    onSuccess: (mock) => {
      toast.success(mock.enabled ? "Mock enabled" : "Mock disabled");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (mock: Mock) => deleteMock(mock.id),
    onSuccess: () => {
      toast.success("Mock deleted");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <>
      <PageHeader
        title="Mock APIs"
        description="Create fake API endpoints. Call them at /mock/<path> and they answer with the response you set."
        actions={
          <Button onClick={() => setEditing("new")}>
            <PlusIcon />
            New mock
          </Button>
        }
      />

      <Card>
        {mocks.isLoading && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
        {mocks.isError && <p className="p-6 text-sm text-destructive">{errorMessage(mocks.error)}</p>}
        {mocks.data?.length === 0 && (
          <EmptyState
            title="No mocks yet"
            description="Create your first mock API to get started."
            action={<Button onClick={() => setEditing("new")}>New mock</Button>}
          />
        )}
        {!!mocks.data?.length && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">On</th>
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium">Endpoint</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Delay</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {mocks.data.map((mock) => (
                  <tr key={mock.id} className={`transition-colors hover:bg-muted/40 ${mock.enabled ? "" : "opacity-60"}`}>
                    <td className="px-4 py-3">
                      <Switch
                        checked={mock.enabled}
                        onCheckedChange={() => toggle.mutate(mock)}
                        aria-label={mock.enabled ? "Disable" : "Enable"}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <MethodBadge method={mock.method} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[15px] font-medium break-all">{mock.path}</div>
                      <div className="text-xs text-muted-foreground">
                        {mock.name}
                        {!mock.enabled && " · off, answers 503"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge code={mock.status_code} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[13px] whitespace-nowrap text-muted-foreground">{mock.delay_ms} ms</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" title="Copy URL" onClick={() => copyToClipboard(mockUrl(mock.path))}>
                          <CopyIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" title="Edit" onClick={() => setEditing(mock)}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" title="Delete" onClick={() => setDeleting(mock)}>
                          <Trash2Icon className="text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && <MockForm mock={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this mock?"
        description={deleting ? `${deleting.method} ${deleting.path} will stop working.` : ""}
        confirmLabel="Delete"
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </>
  );
}
