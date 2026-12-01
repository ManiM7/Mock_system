import { useQueryClient } from "@tanstack/react-query";
import { HistoryIcon, Loader2Icon, SendIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import type { KeyValue, Mock } from "@/api/types";
import { MethodBadge, StatusBadge } from "@/components/badges";
import { BodyViewer } from "@/components/body-viewer";
import { CodeEditor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { KeyValueEditor, KeyValueTable } from "@/components/key-value";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/overlays";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { buildCurl, formatDuration, mockUrl, samplePath } from "@/lib/utils";

interface Result {
  status: number;
  headers: KeyValue[];
  body: string;
  elapsed: number;
  logId: string | null;
}

export function TryItDialog({ mock, open, onOpenChange }: { mock: Mock; open: boolean; onOpenChange: (o: boolean) => void }) {
  const hasBody = !["GET", "HEAD", "OPTIONS"].includes(mock.method);
  const [url, setUrl] = useState(() => mockUrl(samplePath(mock.path)));
  const [headers, setHeaders] = useState<KeyValue[]>(
    hasBody ? [{ name: "Content-Type", value: "application/json" }] : [],
  );
  const [body, setBody] = useState(hasBody ? '{\n  "example": true\n}' : "");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const qc = useQueryClient();

  const validHeaders = headers.filter((h) => h.name.trim());

  const send = async () => {
    setSending(true);
    setError(null);
    const started = performance.now();
    try {
      const res = await fetch(url, {
        method: mock.method,
        headers: validHeaders.map((h) => [h.name.trim(), h.value] as [string, string]),
        body: hasBody && body ? body : undefined,
      });
      const text = await res.text();
      setResult({
        status: res.status,
        headers: [...res.headers.entries()].map(([name, value]) => ({ name, value })),
        body: text,
        elapsed: performance.now() - started,
        logId: res.headers.get("x-mock-log-id"),
      });
      qc.invalidateQueries({ queryKey: ["history"] });
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const contentType = result?.headers.find((h) => h.name === "content-type")?.value;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Send a test request</DialogTitle>
          <DialogDescription>
            This calls the mock exactly like an external client would, so it will be recorded in the history.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <MethodBadge method={mock.method} className="h-9 w-20 text-xs" />
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="font-mono text-[13px]"
            aria-label="Request URL"
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
          <Button onClick={send} disabled={sending}>
            {sending ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
            Send
          </Button>
        </div>

        <div className="grid gap-4">
          <div className="space-y-2">
            <Label>Request headers</Label>
            <KeyValueEditor value={headers} onChange={setHeaders} />
          </div>
          {hasBody && (
            <div className="space-y-2">
              <Label>Request body</Label>
              <CodeEditor value={body} onChange={setBody} language="json" minHeight="90px" maxHeight="200px" />
            </div>
          )}
          <div className="flex justify-end">
            <CopyButton
              showLabel
              label="Copy as cURL"
              text={buildCurl({ method: mock.method, url, headers: validHeaders, body: hasBody ? body : undefined })}
            />
          </div>
        </div>

        {error && (
          <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>
        )}

        {result && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge code={result.status} withText />
              <span className="text-sm text-muted-foreground">{formatDuration(result.elapsed)}</span>
              {result.logId && (
                <Button asChild variant="link" size="xs" className="ml-auto">
                  <Link to={`/history/${result.logId}`} onClick={() => onOpenChange(false)}>
                    <HistoryIcon />
                    Open in history
                  </Link>
                </Button>
              )}
            </div>
            <Tabs defaultValue="body">
              <TabsList>
                <TabsTrigger value="body">Body</TabsTrigger>
                <TabsTrigger value="headers">Headers ({result.headers.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="body" className="pt-3">
                <BodyViewer body={result.body} contentType={contentType} />
              </TabsContent>
              <TabsContent value="headers" className="pt-3">
                <KeyValueTable items={result.headers} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
