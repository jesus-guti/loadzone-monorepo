"use client";

import { cn } from "@repo/design-system/lib/utils";
import { type ReactElement, useState } from "react";
import type { Formation } from "./derive";
import { formationLines, type Slots } from "./lineup";

export type PlayerChip = {
  readonly label: string;
  readonly detail: string;
  readonly imageUrl: string | null;
  readonly initials: string;
};

type PitchProps = {
  readonly formation: Formation;
  readonly slots: Slots;
  readonly selectedId: string | null;
  readonly chip: (playerId: string) => PlayerChip;
  readonly onSlot: (index: number) => void;
};

const slotButtonClass =
  "flex min-h-11 min-w-0 flex-1 flex-col items-center rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

function slotName(index: number, chip: PlayerChip | null): string {
  if (!chip) {
    return `Puesto ${index + 1}, libre`;
  }
  return chip.detail.length > 0
    ? `Puesto ${index + 1}, ${chip.label}, ${chip.detail}`
    : `Puesto ${index + 1}, ${chip.label}`;
}

function PlayerDisc(props: {
  readonly imageUrl: string | null;
  readonly initials: string;
  readonly selected: boolean;
}): ReactElement {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageUrl = props.imageUrl;
  const showPhoto =
    imageUrl !== null && imageUrl.length > 0 && failedUrl !== imageUrl;
  return (
    <span
      className={cn(
        "inline-flex size-11 shrink-0 rounded-full",
        props.selected && "ring-4 ring-brand"
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-full items-center justify-center overflow-hidden rounded-full border border-border-secondary bg-bg-primary font-semibold text-text-primary text-xs"
      >
        {showPhoto && imageUrl ? (
          <img
            alt=""
            className="size-full object-cover"
            onError={() => setFailedUrl(imageUrl)}
            src={imageUrl}
          />
        ) : (
          props.initials
        )}
      </span>
    </span>
  );
}

export function PlayerBubble(props: {
  readonly chip: PlayerChip | null;
  readonly selected: boolean;
}): ReactElement {
  const chip = props.chip;
  return (
    <span className="flex w-full min-w-0 flex-col items-center gap-1">
      {chip ? (
        <PlayerDisc
          imageUrl={chip.imageUrl}
          initials={chip.initials}
          selected={props.selected}
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-brand border-dashed bg-bg-primary font-semibold text-text-secondary"
        >
          +
        </span>
      )}
      <span
        className={cn(
          "inline-block max-w-full truncate rounded-sm bg-bg-primary/90 px-1 text-center font-medium text-xs",
          chip ? "text-text-primary" : "text-text-secondary"
        )}
      >
        {chip?.label ?? "Libre"}
      </span>
      <span
        className={cn(
          "inline-block h-4 max-w-full truncate px-1 text-center text-text-secondary text-xs",
          chip && chip.detail.length > 0 && "rounded-sm bg-bg-primary/90"
        )}
      >
        {chip && chip.detail.length > 0 ? chip.detail : "\u00a0"}
      </span>
    </span>
  );
}

function PitchMarkings(): ReactElement {
  const pen = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.25,
    vectorEffect: "non-scaling-stroke" as const,
  };
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-text-primary/50"
      preserveAspectRatio="none"
      viewBox="0 0 68 105"
    >
      <rect height="103" width="66" x="1" y="1" {...pen} />
      <line x1="1" x2="67" y1="52.5" y2="52.5" {...pen} />
      <circle cx="34" cy="52.5" r="9.15" {...pen} />
      <circle cx="34" cy="52.5" fill="currentColor" r="0.6" />
      <rect height="16.5" width="40.3" x="13.85" y="1" {...pen} />
      <rect height="16.5" width="40.3" x="13.85" y="87.5" {...pen} />
      <rect height="5.5" width="18.3" x="24.85" y="1" {...pen} />
      <rect height="5.5" width="18.3" x="24.85" y="98.5" {...pen} />
      <circle cx="34" cy="12" fill="currentColor" r="0.45" />
      <circle cx="34" cy="93" fill="currentColor" r="0.45" />
    </svg>
  );
}

/** The eleven drawn on the pitch, attack on top. */
export function Pitch(props: PitchProps): ReactElement {
  return (
    <section
      aria-label="Campo"
      className="relative aspect-[68/105] w-full overflow-hidden rounded-md border border-border-secondary bg-[color-mix(in_oklch,var(--brand)_34%,var(--bg-secondary))]"
    >
      <PitchMarkings />
      <div className="absolute inset-0 flex flex-col-reverse justify-between px-2 py-4">
        {formationLines(props.formation).map((line) => (
          <div className="flex w-full" key={line[0]}>
            {line.map((index) => {
              const playerId = props.slots[index] ?? null;
              const chip = playerId ? props.chip(playerId) : null;
              const selected =
                playerId !== null && playerId === props.selectedId;
              return (
                <button
                  aria-label={slotName(index, chip)}
                  aria-pressed={selected}
                  className={slotButtonClass}
                  key={index}
                  onClick={() => props.onSlot(index)}
                  type="button"
                >
                  <PlayerBubble chip={chip} selected={selected} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
