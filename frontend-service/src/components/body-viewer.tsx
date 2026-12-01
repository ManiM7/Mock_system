import { AlertTriangleIcon } from "lucide-react";
import { useState } from "react";

import type { BodyEncoding } from "@/api/types";
import { CodeEditor, languageFor } from "@/components/code-editor";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { formatBytes, tryFormatJson } from "@/lib/utils";

export function BodyViewer({
  body,
  contentType,
  encoding = "utf-8",
  size,
  truncated,
}: {
  body: string;
  contentType?: string | null;
  encoding?: BodyEncoding;
  size?: number;
  truncated?: boolean;
}) {
  const [pretty, setPretty] = useState(true);
  const language = encoding === "base64" ? "text" : languageFor(contentType, body);
  const formatted = language === "json" ? tryFormatJson(body) : null;
  const shown = pretty && formatted ? formatted : body;

  if (!body) return <p className="text-sm text-muted-foreground italic">Empty body</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-mono">{contentType || "no content-type"}</span>
        {size !== undefined && <span>· {formatBytes(size)}</span>}
        {encoding === "base64" && <span>· binary, shown as base64</span>}
        <div className="ml-auto flex items-center gap-1">
          {formatted && formatted !== body && (
            <Button variant="ghost" size="xs" onClick={() => setPretty((p) => !p)}>
              {pretty ? "Raw" : "Pretty"}
            </Button>
          )}
          <CopyButton text={shown} label="Copy body" />
        </div>
      </div>
      {truncated && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangleIcon className="size-3.5" />
          Body was larger than the logging limit and has been truncated.
        </p>
      )}
      <CodeEditor value={shown} language={language} readOnly minHeight="60px" maxHeight="420px" />
    </div>
  );
}
