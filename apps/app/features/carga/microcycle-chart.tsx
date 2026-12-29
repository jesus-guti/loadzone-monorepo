"use client";

import { cn } from "@repo/design-system/lib/utils";
import { useEffect, useRef } from "react";
import { type Microcycle, microcycleStatus } from "./microcycles";

export function MicrocycleChart({
  microcycles,
  today,
  selected,
  onSelect,
}: {
  readonly microcycles: readonly Microcycle[];
  readonly today: string;
  readonly selected: Microcycle;
  readonly onSelect: (index: number) => void;
}) {
  const current = microcycles.find(
    (microcycle) => microcycleStatus(microcycle, today) === "en-curso"
  );
  const max = Math.max(...microcycles.map((item) => item.loadSum), 1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = scrollRef.current;
    const bar = selectedRef.current;
    if (root && bar) {
      root.scrollLeft = bar.offsetLeft + bar.offsetWidth - root.clientWidth;
    }
  }, []);

  return (
    <section aria-label="Carga por microciclo">
      <div className="flex flex-wrap justify-between gap-x-3 text-[11px] text-text-secondary uppercase tracking-[0.14em]">
        <h3 className="font-semibold">Carga por microciclo</h3>
        <p aria-live="polite" className="tabular-nums">
          Microciclo {selected.index} · {selected.loadSum}
          {selected === current ? " · en curso" : null}
        </p>
      </div>
      <div
        className="relative flex gap-0.5 overflow-x-auto pt-1"
        ref={scrollRef}
      >
        {microcycles.map((microcycle) => {
          const isCurrent = microcycle === current;
          const isSelected = microcycle === selected;
          const label = `Microciclo ${microcycle.index}: ${microcycle.loadSum}${isCurrent ? ", en curso" : ""}`;
          return (
            <button
              aria-label={label}
              aria-pressed={isSelected}
              className="flex min-w-6 flex-1 flex-col items-center gap-0.5 md:min-w-3.5"
              key={microcycle.index}
              onClick={() => onSelect(microcycle.index)}
              ref={isSelected ? selectedRef : null}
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
