"use client";

import { cn } from "@repo/design-system/lib/utils";
import type { JSX } from "react";

type FocusProgressProperties = {
  readonly total: number;
  readonly current: number;
  readonly label: string;
};

/** Thin Focus progress: dots + current/total caption. */
export function FocusProgress({
  total,
  current,
  label,
}: FocusProgressProperties): JSX.Element {
  const clamped = Math.min(Math.max(current, 0), Math.max(total - 1, 0));
  const dotClass = (index: number): string => {
    if (index < clamped) {
      return "bg-brand";
    }
    if (index === clamped) {
      return "scale-125 bg-text-primary";
    }
    return "bg-bg-tertiary";
  };

  return (
    <div className="space-y-2">
      <div aria-hidden className="flex items-center justify-center gap-2">
        {Array.from({ length: total }, (_, index) => (
          <span
            className={cn("size-2 rounded-full transition", dotClass(index))}
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length decorative dots that are never reordered
            key={index}
          />
        ))}
      </div>
      <p className="text-center font-medium text-text-tertiary text-xs uppercase tracking-wide">
        {label}
      </p>
    </div>
  );
}
