// Pop-up form to create a new mock or edit an existing one.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { createMock, errorMessage, METHODS, type Mock, type MockInput, toInput, updateMock } from "@/api";
import { KeyValueEditor } from "@/components/key-value";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Switch, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/overlays";
import { formatBody, mockUrl } from "@/lib/utils";

const NEW_MOCK: MockInput = {
  name: "",
  method: "GET",
  path: "/",
  status_code: 200,
  headers: [{ name: "Content-Type", value: "application/json" }],
  body: '{\n  "message": "Hello"\n}',
  delay_ms: 0,
  enabled: true,
};

export function MockForm({ mock, onClose }: { mock: Mock | null; onClose: () => void }) {
  const [form, setForm] = useState<MockInput>(mock ? toInput(mock) : NEW_MOCK);
  const queryClient = useQueryClient();

  /** Change one field of the form. */
  const set = <K extends keyof MockInput>(field: K, value: MockInput[K]) => setForm({ ...form, [field]: value });

  const save = useMutation({
    mutationFn: () => {
      const data = { ...form, headers: form.headers.filter((h) => h.name.trim() !== "") };
      return mock ? updateMock(mock.id, data) : createMock(data);
    },
    onSuccess: () => {
      toast.success(mock ? "Mock updated" : "Mock created");
      queryClient.invalidateQueries({ queryKey: ["mocks"] });
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <div className="space-y-1">
          <DialogTitle className="text-lg font-semibold">{mock ? "Edit mock" : "New mock"}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Calls to <span className="font-mono">{mockUrl(form.path || "/")}</span> will get this response.
          </DialogDescription>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Get users (optional)" />
          </div>

          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="method">Method</Label>
              <Select id="method" value={form.method} onChange={(e) => set("method", e.target.value)}>
                {METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="path">Endpoint path</Label>
              <Input
                id="path"
                value={form.path}
                onChange={(e) => set("path", e.target.value)}
                placeholder="/api/users"
                className="font-mono"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="status">Status code</Label>
              <Input
                id="status"
                type="number"
                min={200}
                max={599}
                value={form.status_code}
                onChange={(e) => set("status_code", Number(e.target.value))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="delay">Delay (ms)</Label>
              <Input
                id="delay"
                type="number"
                min={0}
                max={60000}
                step={100}
                value={form.delay_ms}
                onChange={(e) => set("delay_ms", Number(e.target.value))}
              />
            </div>
            <div className="flex items-end gap-2 pb-2">
              <Switch id="enabled" checked={form.enabled} onCheckedChange={(on) => set("enabled", on)} />
              <Label htmlFor="enabled">{form.enabled ? "Enabled" : "Disabled"}</Label>
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Tip: use 2xx for success, 4xx/5xx to simulate errors (e.g. 404, 500).
          </p>

          <div className="space-y-1.5">
            <Label>Response headers</Label>
            <KeyValueEditor value={form.headers} onChange={(headers) => set("headers", headers)} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="body">Response body</Label>
              <Button type="button" variant="ghost" size="xs" onClick={() => set("body", formatBody(form.body))}>
                Format JSON
              </Button>
            </div>
            <Textarea
              id="body"
              value={form.body}
              onChange={(e) => set("body", e.target.value)}
              rows={8}
              className="font-mono text-[13px]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
