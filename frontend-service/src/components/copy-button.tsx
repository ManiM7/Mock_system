import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlays";
import { copyText } from "@/lib/utils";

export function CopyButton({
  text,
  label = "Copy",
  toastMessage = "Copied to clipboard",
  showLabel = false,
}: {
  text: string;
  label?: string;
  toastMessage?: string;
  showLabel?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    if (await copyText(text)) {
      setCopied(true);
      toast.success(toastMessage);
      setTimeout(() => setCopied(false), 1500);
    } else {
      toast.error("Could not copy");
    }
  };
  const icon = copied ? <CheckIcon className="text-success" /> : <CopyIcon />;
  if (showLabel)
    return (
      <Button variant="outline" size="sm" onClick={onClick}>
        {icon}
        {label}
      </Button>
    );
  return (
    <Tooltip content={label}>
      <Button variant="ghost" size="icon-xs" onClick={onClick} aria-label={label}>
        {icon}
      </Button>
    </Tooltip>
  );
}
