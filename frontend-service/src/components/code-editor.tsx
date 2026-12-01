import { html } from "@codemirror/lang-html";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { xml } from "@codemirror/lang-xml";
import { linter } from "@codemirror/lint";
import { EditorView } from "@codemirror/view";
import CodeMirror, { type Extension } from "@uiw/react-codemirror";
import { useMemo } from "react";

import { useTheme } from "@/hooks/use-theme";

export type CodeLanguage = "json" | "html" | "xml" | "text";

export function languageFor(contentType: string | null | undefined, body = ""): CodeLanguage {
  const ct = (contentType ?? "").toLowerCase();
  if (ct.includes("json")) return "json";
  if (ct.includes("html")) return "html";
  if (ct.includes("xml")) return "xml";
  if (!ct) {
    const t = body.trim();
    if (t.startsWith("{") || t.startsWith("[")) return "json";
    if (t.startsWith("<")) return t.slice(0, 200).toLowerCase().includes("<html") ? "html" : "xml";
  }
  return "text";
}

export function CodeEditor({
  value,
  onChange,
  language = "text",
  readOnly = false,
  minHeight = "180px",
  maxHeight = "480px",
  placeholder,
}: {
  value: string;
  onChange?: (value: string) => void;
  language?: CodeLanguage;
  readOnly?: boolean;
  minHeight?: string;
  maxHeight?: string;
  placeholder?: string;
}) {
  const { theme } = useTheme();
  const extensions = useMemo(() => {
    const ext: Extension[] = [EditorView.lineWrapping];
    if (language === "json") {
      ext.push(json());
      if (!readOnly) ext.push(linter(jsonParseLinter()));
    }
    if (language === "html") ext.push(html());
    if (language === "xml") ext.push(xml());
    return ext;
  }, [language, readOnly]);

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      theme={theme}
      extensions={extensions}
      readOnly={readOnly}
      editable={!readOnly}
      minHeight={minHeight}
      maxHeight={maxHeight}
      placeholder={placeholder}
      basicSetup={{ foldGutter: true, highlightActiveLine: !readOnly, highlightActiveLineGutter: !readOnly }}
      className="cm-theme overflow-hidden rounded-md border"
    />
  );
}
