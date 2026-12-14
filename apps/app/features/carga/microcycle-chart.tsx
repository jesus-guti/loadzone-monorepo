"use client";

import { cn } from "@repo/design-system/lib/utils";
import { useEffect, useRef, useState } from "react";
import { type Microcycle, microcycleStatus } from "./microcycles";

/**
 * Season comparison of each microcycle's load sum. It sits outside the grid's
 * horizontal scroll so many weeks stay visible at once.
 */
export function MicrocycleChart({
  microcycles,
  today,
  onSelect,
}: {
  readonly microcycles: readonly Microcycle[];
  readonly today: string;
  readonly onSelect: (monday: string) => void;
}) {
  const current = microcycles.find(
    (microcycle) => microcycleStatus(microcycle, today) === "en-curso"
  );
  const [picked, setPicked] = useState<number | null>(null);
  const selected =
    microcycles.find((microcycle) => microcycle.index === picked) ??
    current ??
    [...microcycles]
      .reverse()
      .find((microcycle) => microcycleStatus(microcycle, today) === "pasado") ??
    microcycles[0];
  const max = Math.max(...microcycles.map((item) => item.loadSum), 1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLButtonElement>(null);

  // On narrow screens, open with the current week at the right edge so the
  // visible bars are past weeks rather than empty future ones.
  useEffect(() => {
    const root = scrollRef.current;
    const bar = currentRef.current;
    if (root && bar) {
      root.scrollLeft +=
        bar.getBoundingClientRect().right - root.getBoundingClientRect().right;
    }
  }, []);

  if (!selected) {
    return null;
  }

  return (
    <section
      aria-label="Carga por microciclo"
      className="shrink-0 border-border-primary border-t px-3 py-2"
    >
      <div className="flex flex-wrap justify-between gap-x-3 text-[11px] text-text-secondary uppercase tracking-[0.14em]">
        <h2 className="font-semibold">Carga por microciclo</h2>
        <p aria-live="polite" className="tabular-nums">
          Microciclo {selected.index} · {selected.loadSum}
          {selected === current ? " · en curso" : null}
        </p>
      </div>
      <div className="flex gap-0.5 overflow-x-auto pt-1" ref={scrollRef}>
        {microcycles.map((microcycle) => {
          const monday = microcycle.days[0]?.key;
          const isCurrent = microcycle === current;
          const isSelected = microcycle === selected;
          const label = `Microciclo ${microcycle.index}: ${microcycle.loadSum}${isCurrent ? ", en curso" : ""}`;
          return (
            <button
              aria-label={label}
              aria-pressed={isSelected}
              className="flex min-w-6 flex-1 flex-col items-center gap-0.5 md:min-w-3.5"
              key={microcycle.index}
              onClick={() => {
                setPicked(microcycle.index);
                if (monday) {
                  onSelect(monday);
                }
              }}
              ref={isCurrent ? currentRef : null}
              title={label}
              type="button"
            >
              <span className="flex h-24 w-full flex-col items-center justify-end">
                <span
                  className={cn(
                    "min-h-0.5 w-full max-w-7 rounded-t-sm",
                    isSelected ? "bg-brand" : "bg-brand/50",
                    isCurrent
                      ? "border border-brand border-dashed bg-brand/20"
                      : null
                  )}
                  style={{ height: `${(microcycle.loadSum / max) * 100}%` }}
                />
              </span>
              <span
                className={cn(
                  "text-[10px] tabular-nums",
                  isSelected
                    ? "font-bold text-text-primary"
                    : "text-text-tertiary"
                )}
              >
                {microcycle.index}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
