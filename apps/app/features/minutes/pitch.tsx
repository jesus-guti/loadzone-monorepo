import { cn } from "@repo/design-system/lib/utils";
import type { ReactElement } from "react";
import type { Formation } from "./derive";
import { formationLines, type Slots } from "./lineup";

export type PlayerChip = {
  readonly label: string;
  readonly detail: string;
};

type PitchProps = {
  readonly formation: Formation;
  readonly slots: Slots;
  readonly selectedId: string | null;
  readonly chip: (playerId: string) => PlayerChip;
  readonly onSlot: (index: number) => void;
};

/** The eleven drawn on the pitch, attack on top. */
export function Pitch(props: PitchProps): ReactElement {
  return (
    <div className="relative flex min-h-80 flex-col-reverse justify-between gap-2 rounded-md border border-border-secondary bg-brand/10 px-1 py-3">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-1/2 border-bg-primary border-t"
      />
      <div
        aria-hidden="true"
        className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 size-20 rounded-full border border-bg-primary"
      />
      {formationLines(props.formation).map((line) => (
        <div className="relative flex justify-around" key={line[0]}>
          {line.map((index) => {
            const playerId = props.slots[index] ?? null;
            const chip = playerId ? props.chip(playerId) : null;
            const selected = playerId !== null && playerId === props.selectedId;
            return (
              <button
                aria-pressed={selected}
                className="flex min-h-14 w-0 min-w-0 flex-1 flex-col items-center gap-0.5"
                key={index}
                onClick={() => props.onSlot(index)}
                type="button"
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full border-2 font-semibold text-xs",
                    chip
                      ? "border-bg-primary bg-brand text-brand-foreground"
                      : "border-brand border-dashed bg-bg-primary text-text-secondary",
                    selected ? "bg-text-primary text-bg-primary" : null
                  )}
                >
                  {chip ? index + 1 : "+"}
                </span>
                <span className="w-full truncate px-0.5 font-medium text-xs">
                  {chip?.label ?? "Libre"}
                </span>
                <span className="text-[11px] text-text-secondary">
                  {chip?.detail}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
