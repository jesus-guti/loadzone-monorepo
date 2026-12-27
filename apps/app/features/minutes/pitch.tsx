"use client";

import {
  type DraggableSyntheticListeners,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import { cn } from "@repo/design-system/lib/utils";
import { type ReactElement, type ReactNode, useState } from "react";
import type { Formation } from "./derive";
import { formationLines, type Slots, STARTER_COUNT } from "./lineup";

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
  readonly drag?: boolean;
};

const PLAYER_DRAG_PREFIX = "player:";
const SLOT_DROP_PREFIX = "slot:";

export function playerDragId(playerId: string): string {
  return `${PLAYER_DRAG_PREFIX}${playerId}`;
}

const COPIED_LINEUP_PLAYER_DRAG = /useDraggable\(\s*\{\s*id:\s*playerDragId\(/g;

export const COPIED_LINEUP_PLAYER_DRAG_ERROR =
  "Use useLineupPlayerDrag from @/features/minutes/pitch. Do not call useDraggable with playerDragId again.";

export function copiedLineupPlayerDragLines(source: string): readonly number[] {
  COPIED_LINEUP_PLAYER_DRAG.lastIndex = 0;
  return [...source.matchAll(COPIED_LINEUP_PLAYER_DRAG)].map((match) => {
    const start = match.index ?? 0;
    return source.slice(0, start).split("\n").length;
  });
}

export function useLineupPlayerDrag(playerId: string): {
  readonly isDragging: boolean;
  readonly listeners: DraggableSyntheticListeners;
  readonly setNodeRef: (element: HTMLElement | null) => void;
} {
  const drag = useDraggable({ id: playerDragId(playerId) });
  return {
    isDragging: drag.isDragging,
    listeners: drag.listeners,
    setNodeRef: drag.setNodeRef,
  };
}

export function slotDropId(index: number): string {
  return `${SLOT_DROP_PREFIX}${index}`;
}

export function playerIdFromDragId(id: unknown): string | null {
  if (typeof id !== "string" || !id.startsWith(PLAYER_DRAG_PREFIX)) {
    return null;
  }
  const playerId = id.slice(PLAYER_DRAG_PREFIX.length);
  return playerId.length > 0 ? playerId : null;
}

const DIGITS_RE = /^\d+$/;

export function slotIndexFromDropId(id: unknown): number | null {
  if (typeof id !== "string" || !id.startsWith(SLOT_DROP_PREFIX)) {
    return null;
  }
  const raw = id.slice(SLOT_DROP_PREFIX.length);
  if (!DIGITS_RE.test(raw)) {
    return null;
  }
  const index = Number(raw);
  if (!Number.isInteger(index) || index < 0 || index >= STARTER_COUNT) {
    return null;
  }
  return index;
}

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
        props.selected ? "ring-4 ring-brand" : null
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-full items-center justify-center overflow-hidden rounded-full border border-border-secondary bg-bg-primary font-semibold text-text-primary text-xs"
      >
        {showPhoto ? (
          // biome-ignore lint/performance/noImgElement: player photo is an arbitrary remote URL, not a configured next/image host
          // biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError only swaps in the fallback
          <img
            alt=""
            className="size-full object-cover"
            height={44}
            onError={() => setFailedUrl(imageUrl)}
            src={imageUrl}
            width={44}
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
          chip !== null && chip.detail.length > 0
            ? "rounded-sm bg-bg-primary/90"
            : null
        )}
      >
        {chip !== null && chip.detail.length > 0 ? chip.detail : "\u00a0"}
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

function slotClass(dragging: boolean, dropActive: boolean): string {
  return cn(
    slotButtonClass,
    dragging && "opacity-40",
    dropActive && "outline-2 outline-brand outline-offset-2"
  );
}

function PitchSlotButton(props: {
  readonly label: string;
  readonly pressed: boolean;
  readonly dragging: boolean;
  readonly dropActive: boolean;
  readonly draggable: boolean;
  readonly onPress: () => void;
  readonly nodeRef?: (node: HTMLElement | null) => void;
  readonly listeners?: DraggableSyntheticListeners;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <button
      ref={props.nodeRef}
      type="button"
      {...props.listeners}
      aria-label={props.label}
      aria-pressed={props.pressed}
      className={slotClass(props.dragging, props.dropActive)}
      {...(props.dragging ? { "data-drag-source": "true" } : {})}
      {...(props.dropActive ? { "data-drop-active": "true" } : {})}
      {...(props.draggable ? { "data-lineup-draggable": "true" } : {})}
      onClick={props.onPress}
    >
      {props.children}
    </button>
  );
}

function DropPitchSlot(props: {
  readonly index: number;
  readonly label: string;
  readonly pressed: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const drop = useDroppable({ id: slotDropId(props.index) });
  return (
    <PitchSlotButton
      draggable={false}
      dragging={false}
      dropActive={drop.isOver}
      label={props.label}
      nodeRef={drop.setNodeRef}
      onPress={props.onPress}
      pressed={props.pressed}
    >
      {props.children}
    </PitchSlotButton>
  );
}

function DragPitchSlot(props: {
  readonly index: number;
  readonly playerId: string;
  readonly label: string;
  readonly pressed: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}): ReactElement {
  const drag = useLineupPlayerDrag(props.playerId);
  const drop = useDroppable({ id: slotDropId(props.index) });
  return (
    <PitchSlotButton
      draggable
      dragging={drag.isDragging}
      dropActive={drop.isOver}
      label={props.label}
      listeners={drag.listeners}
      nodeRef={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      onPress={props.onPress}
      pressed={props.pressed}
    >
      {props.children}
    </PitchSlotButton>
  );
}

/** The eleven drawn on the pitch, attack on top. */
export function Pitch(props: PitchProps): ReactElement {
  const drag = props.drag === true;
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
              const label = slotName(index, chip);
              const bubble = <PlayerBubble chip={chip} selected={selected} />;
              const onPress = (): void => {
                props.onSlot(index);
              };
              if (playerId !== null && drag) {
                return (
                  <DragPitchSlot
                    index={index}
                    key={index}
                    label={label}
                    onPress={onPress}
                    playerId={playerId}
                    pressed={selected}
                  >
                    {bubble}
                  </DragPitchSlot>
                );
              }
              if (drag) {
                return (
                  <DropPitchSlot
                    index={index}
                    key={index}
                    label={label}
                    onPress={onPress}
                    pressed={selected}
                  >
                    {bubble}
                  </DropPitchSlot>
                );
              }
              return (
                <PitchSlotButton
                  draggable={false}
                  dragging={false}
                  dropActive={false}
                  key={index}
                  label={label}
                  onPress={onPress}
                  pressed={selected}
                >
                  {bubble}
                </PitchSlotButton>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
