"use client";

import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";

type ScaleInputProperties = {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly value: number | null;
  readonly onChange: (value: number) => void;
  readonly renderLabel?: (value: number) => ReactNode;
  readonly renderCaption?: (value: number) => ReactNode;
  readonly getColor?: (value: number, max: number) => string;
  readonly anchorLabels?: readonly [string, string];
  readonly valueLabels?: Record<number, string>;
  /** False keeps every option at full colour until one is picked. */
  readonly fadeUnanswered?: boolean;
};

function defaultColor(value: number, max: number): string {
  const ratio = value / max;
  if (ratio <= 0.35) {
    return "bg-danger text-danger-foreground";
  }
  if (ratio <= 0.7) {
    return "bg-premium text-premium-foreground";
  }
  return "bg-brand text-brand-foreground";
}

export function ScaleInput({
  name,
  min,
  max,
  value,
  onChange,
  renderLabel,
  renderCaption,
  getColor = defaultColor,
  anchorLabels,
  valueLabels,
  fadeUnanswered = true,
}: ScaleInputProperties) {
  const options = Array.from(
    { length: max - min + 1 },
    (_, index) => min + index
  );

  function handleSelect(next: number) {
    onChange(next);
    if (navigator.vibrate) {
      navigator.vibrate(10);
    }
  }

  let caption: ReactNode = null;
  let showCaption = false;
  if (value !== null) {
    if (renderCaption) {
      caption = renderCaption(value);
      showCaption = true;
    } else if (valueLabels?.[value]) {
      caption = valueLabels[value];
      showCaption = true;
    }
  }

  return (
    <div className="space-y-3">
      <input name={name} type="hidden" value={value ?? ""} />

      <div
        className={cn(
          "grid gap-2",
          options.length <= 5 ? "grid-cols-5" : "grid-cols-6"
        )}
      >
        {options.map((option) => {
          const isSelected = value === option;
          const color = getColor(option, max);
          let label: ReactNode = option;
          if (renderLabel) {
            label = renderLabel(option);
          }
          return (
            <button
              aria-pressed={isSelected}
              className={cn(
                "relative flex aspect-square min-h-12 flex-col items-center justify-center rounded-2xl font-bold text-lg transition-all active:scale-95",
                color,
                {
                  "scale-[1.04] ring-2 ring-text-primary/10": isSelected,
                  "opacity-30 hover:opacity-70":
                    !isSelected && (fadeUnanswered || value !== null),
                }
              )}
              key={option}
              onClick={() => handleSelect(option)}
              type="button"
            >
              {label}
            </button>
          );
        })}
      </div>

      {anchorLabels ? (
        <div className="flex items-center justify-between px-1 font-medium text-text-secondary text-xs">
          <span>{anchorLabels[0]}</span>
          <span>{anchorLabels[1]}</span>
        </div>
      ) : null}

      {showCaption ? (
        <p className="text-center font-semibold text-sm text-text-primary">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
