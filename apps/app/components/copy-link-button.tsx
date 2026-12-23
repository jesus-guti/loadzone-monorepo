"use client";

import { CheckIcon, ClipboardTextIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";
import { toast } from "@repo/design-system/components/sonner";
import { useEffect, useRef, useState } from "react";
import { UI_FEEDBACK_TIMEOUT_MS } from "@/lib/durations";

type CopyLinkButtonProperties = {
  readonly href: string;
  readonly iconOnly?: boolean;
};

export function CopyLinkButton({ href, iconOnly }: CopyLinkButtonProperties) {
  const [copied, setCopied] = useState(false);
  const feedback = useRef<{ timer?: ReturnType<typeof setTimeout> } | null>(
    null
  );

  useEffect(() => {
    const activeFeedback: NonNullable<typeof feedback.current> = {};
    feedback.current = activeFeedback;
    return () => {
      feedback.current = null;
      clearTimeout(activeFeedback.timer);
    };
  }, []);

  async function handleCopy() {
    const activeFeedback = feedback.current;
    if (!activeFeedback) {
      return;
    }
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      if (feedback.current === activeFeedback) {
        toast.error("No se pudo copiar el enlace. Inténtalo de nuevo.");
      }
      return;
    }
    if (feedback.current !== activeFeedback) {
      return;
    }

    clearTimeout(activeFeedback.timer);
    setCopied(true);
    toast.success("Enlace copiado al portapapeles");
    activeFeedback.timer = setTimeout(
      () => setCopied(false),
      UI_FEEDBACK_TIMEOUT_MS
    );
  }

  return (
    <Button
      onClick={handleCopy}
      size="sm"
      type="button"
      variant={iconOnly ? "ghost" : "outline"}
    >
      {copied ? (
        <CheckIcon className="size-4 text-brand" />
      ) : (
        <ClipboardTextIcon className="size-4" />
      )}
      <span className={iconOnly ? "sr-only" : ""}>Copiar enlace</span>
    </Button>
  );
}
