"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { issuePasswordResetLinkAction } from "@/server/actions/user";

/** Admin control: issue a one-time reset link and show it once for copying. */
export function ResetLinkButton({
  userId,
  label,
  copiedLabel,
  note,
}: {
  userId: string;
  label: string;
  copiedLabel: string;
  note: string;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function issue() {
    setError(null);
    startTransition(async () => {
      const result = await issuePasswordResetLinkAction(userId);
      if (result.path) {
        setLink(`${window.location.origin}${result.path}`);
        setCopied(false);
      } else {
        setError(result.error ?? "error");
      }
    });
  }

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  return (
    <div className="flex flex-col gap-1">
      <Button size="sm" variant="outline" onClick={issue} disabled={pending}>
        {label}
      </Button>
      {link && (
        <div className="max-w-xs space-y-1 text-xs">
          <p className="text-muted-foreground">{note}</p>
          <div className="flex items-center gap-1">
            <code className="truncate rounded bg-muted px-1" dir="ltr">{link}</code>
            <Button size="sm" variant="ghost" onClick={copy}>
              {copied ? copiedLabel : "⧉"}
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
