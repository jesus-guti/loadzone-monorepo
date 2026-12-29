"use client";

import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDndContext,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Button } from "@repo/design-system/components/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@repo/design-system/components/sheet";
import { cn } from "@repo/design-system/lib/utils";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";
import { saveMatchLineup } from "./actions";
import {
  changesAreOpen,
  changeWindow,
  closedChangeMessage,
} from "./changes-window";
import {
  FORMATION_LABEL,
  FORMATIONS,
  type Formation,
  minutesPlayedByPlayer,
  REGULATION_END_MINUTE,
  type SubstitutionInput,
} from "./derive";
import {
  assignSlot,
  initials,
  pitchState,
  type Slots,
  STARTER_COUNT,
  shortName,
  substitutionError,
  toSlots,
} from "./lineup";
import { LineupReport, type MatchHeading } from "./lineup-report";
import {
  Pitch,
  PlayerBubble,
  type PlayerChip,
  playerDragId,
  playerIdFromDragId,
  slotIndexFromDropId,
} from "./pitch";

const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";

const POINTER_DRAG_OPTIONS: {
  readonly activationConstraint: { readonly distance: number };
} = {
  activationConstraint: { distance: 8 },
};

const SILENT_LINEUP_ANNOUNCEMENTS = {
  onDragStart(): undefined {
    /* intentionally empty */
  },
  onDragOver(): undefined {
    /* intentionally empty */
  },
  onDragEnd(): undefined {
    /* intentionally empty */
  },
  onDragCancel(): undefined {
    /* intentionally empty */
  },
};

function toggleId(current: string | null, id: string): string | null {
  if (current === id) {
    return null;
  }
  return id;
}

const BENCH_BUTTON_CLASS =
  "flex min-h-11 min-w-0 flex-col items-center rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export type PlayerOption = {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string | null;
};

export type MatchLineupEditorProps = {
  readonly sessionId: string;
  readonly players: readonly PlayerOption[];
  readonly initialFormation: Formation;
  readonly initialStarters: readonly string[];
  readonly initialBench: readonly string[];
  readonly initialSubs: readonly SubstitutionInput[];
  readonly startsAt: string;
  readonly timeZone: string;
  readonly heading: MatchHeading;
  readonly now?: Date;
};

function useChangeClock(startsAt: string, now: Date | undefined): Date {
  const [clock, setClock] = useState<Date>(() => new Date());
  useEffect(() => {
    if (now) {
      return;
    }
    const delay = new Date(startsAt).getTime() - Date.now();
    if (delay <= 0) {
      return;
    }
    const id = window.setTimeout(() => {
      setClock(new Date());
    }, delay);
    return () => {
      window.clearTimeout(id);
    };
  }, [now, startsAt]);
  return now ?? clock;
}

const DEFAULT_CHANGE_MINUTE = 60;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function Section(props: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold text-text-secondary text-xs uppercase tracking-widest">
        {props.title}
      </h2>
      {props.children}
    </section>
  );
}

function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(FINE_POINTER_QUERY);
    const sync = (): void => {
      setFine(media.matches);
    };
    sync();
    media.addEventListener("change", sync);
    return () => {
      media.removeEventListener("change", sync);
    };
  }, []);
  return fine;
}

function LineupDragOverlay(props: {
  readonly chipFor: (playerId: string) => PlayerChip;
}): ReactElement {
  const { active } = useDndContext();
  const playerId = playerIdFromDragId(active?.id);
  return (
    <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
      {playerId ? (
        <div aria-hidden="true" className="size-full">
          <PlayerBubble chip={props.chipFor(playerId)} selected={false} />
        </div>
      ) : null}
    </DragOverlay>
  );
}

function ActiveLineupDrag(props: {
  readonly onDrop: (target: number | null, playerId: string | null) => void;
  readonly chipFor: (playerId: string) => PlayerChip;
  readonly children: ReactNode;
}): ReactElement {
  const sensors = useSensors(useSensor(PointerSensor, POINTER_DRAG_OPTIONS));
  function onDragEnd(event: DragEndEvent): void {
    const playerId = playerIdFromDragId(event.active.id);
    if (playerId === null) {
      return;
    }
    props.onDrop(
      event.over ? slotIndexFromDropId(event.over.id) : null,
      playerId
    );
  }
  return (
    <DndContext
      accessibility={{
        announcements: SILENT_LINEUP_ANNOUNCEMENTS,
        screenReaderInstructions: {
          draggable:
            "Arrastra una burbuja al campo o toca un puesto para elegir titular.",
        },
      }}
      autoScroll={false}
      collisionDetection={pointerWithin}
      onDragEnd={onDragEnd}
      sensors={sensors}
    >
      {props.children}
      <LineupDragOverlay chipFor={props.chipFor} />
    </DndContext>
  );
}

function LineupDragRoot(props: {
  readonly enabled: boolean;
  readonly onDrop: (target: number | null, playerId: string | null) => void;
  readonly chipFor: (playerId: string) => PlayerChip;
  readonly children: ReactNode;
}): ReactElement {
  if (!props.enabled) {
    return <>{props.children}</>;
  }
  return (
    <ActiveLineupDrag chipFor={props.chipFor} onDrop={props.onDrop}>
      {props.children}
    </ActiveLineupDrag>
  );
}

function DraggableBenchButton(props: {
  readonly playerId: string;
  readonly pressed: boolean;
  readonly chip: PlayerChip;
  readonly onPress: () => void;
}): ReactElement {
  const { isDragging, listeners, setNodeRef } = useDraggable({
    id: playerDragId(props.playerId),
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      aria-pressed={props.pressed}
      className={cn(BENCH_BUTTON_CLASS, isDragging ? "opacity-40" : null)}
      {...(isDragging ? { "data-drag-source": "true" } : {})}
      data-lineup-draggable="true"
      onClick={props.onPress}
    >
      <PlayerBubble chip={props.chip} selected={props.pressed} />
    </button>
  );
}

function BenchPlayerButton(props: {
  readonly drag: boolean;
  readonly playerId: string;
  readonly pressed: boolean;
  readonly chip: PlayerChip;
  readonly onPress: () => void;
}): ReactElement {
  if (props.drag) {
    return (
      <DraggableBenchButton
        chip={props.chip}
        onPress={props.onPress}
        playerId={props.playerId}
        pressed={props.pressed}
      />
    );
  }
  return (
    <button
      aria-pressed={props.pressed}
      className={BENCH_BUTTON_CLASS}
      onClick={props.onPress}
      type="button"
    >
      <PlayerBubble chip={props.chip} selected={props.pressed} />
    </button>
  );
}

function Stepper(props: {
  readonly label: string;
  readonly value: string;
  readonly steps: readonly number[];
  readonly onStep: (step: number) => void;
}): ReactElement {
  const button = (step: number): ReactElement => (
    <Button
      aria-label={`${props.label} ${step > 0 ? "+" : ""}${step}`}
      className="size-11"
      key={step}
      onClick={() => props.onStep(step)}
      type="button"
      variant="outline"
    >
      {step > 0 ? `+${step}` : `−${-step}`}
    </Button>
  );
  return (
    <div className="flex items-center justify-center gap-1.5">
      {props.steps.filter((step) => step < 0).map(button)}
      <output className="min-w-12 text-center font-semibold text-lg tabular-nums">
        {props.value}
      </output>
      {props.steps.filter((step) => step > 0).map(button)}
    </div>
  );
}

export function MatchLineupEditor(props: MatchLineupEditorProps): ReactElement {
  const finePointer = useFinePointer();
  const [formation, setFormation] = useState<Formation>(props.initialFormation);
  const [slots, setSlots] = useState(() =>
    toSlots(
      props.initialStarters,
      new Set(props.players.map((player) => player.id))
    )
  );
  const [bench, setBench] = useState<readonly string[]>(() =>
    props.initialBench.filter((id) =>
      props.players.some((player) => player.id === id)
    )
  );
  const [subs, setSubs] = useState<SubstitutionInput[]>([...props.initialSubs]);
  const [editing, setEditing] = useState(
    () => slots.filter(Boolean).length < STARTER_COUNT
  );
  const dragEnabled = editing && finePointer;
  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const [outId, setOutId] = useState<string | null>(null);
  const [inId, setInId] = useState<string | null>(null);
  const [minute, setMinute] = useState(DEFAULT_CHANGE_MINUTE);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const clock = useChangeClock(props.startsAt, props.now);
  const kickoff = changeWindow({
    startsAt: new Date(props.startsAt),
    timeZone: props.timeZone,
    now: clock,
  });
  const changesOpen = changesAreOpen(kickoff);
  const closedMessage = closedChangeMessage(kickoff);

  const starterIds = slots.filter((id): id is string => id !== null);
  const lineup = { starterIds, benchIds: bench, substitutions: subs };
  const played = minutesPlayedByPlayer(lineup);
  const changeError = substitutionError(lineup);
  const changeMinute = Math.min(minute, REGULATION_END_MINUTE);
  // The composer only offers what is legal once the changes up to its minute happened.
  const now = pitchState({
    ...lineup,
    substitutions: subs.filter((change) => change.minute <= changeMinute),
  });
  const outReady = outId !== null && now.onPitch.has(outId);
  const inReady = inId !== null && now.available.has(inId);

  const playerOf = (id: string): PlayerOption | undefined =>
    props.players.find((player) => player.id === id);

  const nameOf = (id: string): string =>
    shortName(playerOf(id)?.name ?? "Jugador");

  function chip(id: string): PlayerChip {
    const name = playerOf(id)?.name ?? "Jugador";
    const left = subs.find((change) => change.playerOutId === id);
    const came = subs.find((change) => change.playerInId === id);
    const marks = [
      came ? `↑${came.minute}'` : null,
      left ? `↓${left.minute}'` : null,
    ].filter(Boolean);
    return {
      label: shortName(name),
      detail: marks.length > 0 ? marks.join(" ") : `${played[id] ?? 0}'`,
      imageUrl: playerOf(id)?.imageUrl ?? null,
      initials: initials(name),
    };
  }

  function addChange(playerInId: string | null): void {
    if (!(changesOpen && outReady)) {
      return;
    }
    const next = [
      ...subs,
      { minute: changeMinute, playerOutId: outId, playerInId },
    ].sort((a, b) => a.minute - b.minute);
    const error = substitutionError({ ...lineup, substitutions: next });
    if (error) {
      setMessage(error);
      return;
    }
    setSubs(next);
    setOutId(null);
    setInId(null);
    setMessage(null);
  }

  function placeAnnouncement(
    before: Slots,
    target: number,
    playerId: string
  ): string {
    const occupant = before[target] ?? null;
    const from = before.indexOf(playerId);
    const name = nameOf(playerId);
    if (from >= 0 && occupant !== null && occupant !== playerId) {
      return `${name} y ${nameOf(occupant)} intercambian el puesto`;
    }
    if (from >= 0) {
      return `${name} cambia de puesto`;
    }
    if (occupant === null) {
      return `${name} pasa a titular`;
    }
    return `${name} entra y ${nameOf(occupant)} pasa al banquillo`;
  }

  function choose(target: number | null, playerId: string | null): void {
    const next = assignSlot(slots, bench, target, playerId);
    const changed = next.slots !== slots || next.bench !== bench;
    if (next.slots !== slots) {
      setSlots(next.slots);
    }
    if (next.bench !== bench) {
      setBench(next.bench);
    }
    if (changed && playerId !== null && typeof target === "number") {
      setMessage(placeAnnouncement(slots, target, playerId));
    }
    if (openSlot !== null && target === openSlot) {
      setOpenSlot(null);
    }
  }

  async function save(): Promise<void> {
    setPending(true);
    try {
      const result = await saveMatchLineup({
        sessionId: props.sessionId,
        formation,
        starterIds,
        benchIds: [...bench],
        substitutions: subs,
      });
      setMessage(
        result.success ? "Alineación guardada" : (result.error ?? "Error")
      );
    } catch {
      setMessage("Error");
    } finally {
      setPending(false);
    }
  }

  const canAddChange = outReady && inReady;
  const outsideEleven = props.players.filter(
    (player) => !slots.includes(player.id)
  );

  const benchIds: readonly string[] = editing
    ? outsideEleven.map((player) => player.id)
    : bench;

  function dragChip(id: string): PlayerChip {
    const face = chip(id);
    if (slots.includes(id)) {
      return face;
    }
    return {
      ...face,
      detail: bench.includes(id) ? "Banquillo" : "Fuera",
    };
  }

  return (
    <div
      className="mx-auto flex w-full max-w-md flex-col gap-5"
      data-lineup-drag={dragEnabled ? "on" : "off"}
    >
      <div className="flex items-center justify-between gap-3">
        <select
          aria-label="Sistema de juego"
          className="h-9 rounded-lg border border-border-secondary bg-bg-primary px-2.5 font-medium text-sm"
          onChange={(event) => {
            const next = FORMATIONS.find((item) => item === event.target.value);
            if (next) {
              setFormation(next);
            }
          }}
          value={formation}
        >
          {FORMATIONS.map((item) => (
            <option key={item} value={item}>
              {FORMATION_LABEL[item]}
            </option>
          ))}
        </select>
        <span className="text-sm text-text-secondary tabular-nums">
          {starterIds.length}/{STARTER_COUNT}
        </span>
        <Button
          className="h-9"
          onClick={() => {
            setEditing((current) => !current);
            setOutId(null);
            setInId(null);
          }}
          type="button"
          variant={editing ? "default" : "outline"}
        >
          {editing ? "Listo" : "Editar once"}
        </Button>
      </div>

      <LineupDragRoot chipFor={dragChip} enabled={dragEnabled} onDrop={choose}>
        <Pitch
          chip={chip}
          drag={dragEnabled}
          formation={formation}
          onSlot={(index) => {
            if (editing || !changesOpen) {
              if (editing || (slots[index] ?? null) === null) {
                setOpenSlot(index);
              }
              return;
            }
            const id = slots[index] ?? null;
            if (id === null) {
              setOpenSlot(index);
            } else if (now.onPitch.has(id)) {
              setOutId((current) => toggleId(current, id));
            }
          }}
          selectedId={changesOpen === true && outReady ? outId : null}
          slots={slots}
        />

        <Section title={`Banquillo · ${bench.length}`}>
          {editing ? (
            <p className="text-sm text-text-secondary">
              {dragEnabled
                ? "Arrastra una burbuja al campo o toca un puesto para elegir titular."
                : "Toca un puesto para elegir titular. Marca aquí quién va al banquillo."}
            </p>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            {benchIds.map((id) => {
              const onBench = bench.includes(id);
              const selected = editing ? onBench : inId === id && inReady;
              // A substitute on the pitch is picked here to leave again.
              const onPitch = !editing && changesOpen && now.onPitch.has(id);
              const pressed = selected || (outId === id && onPitch);
              const face = chip(id);
              let detail = face.detail;
              if (editing) {
                detail = onBench ? "Banquillo" : "Fuera";
              }
              return (
                <BenchPlayerButton
                  chip={{
                    ...face,
                    detail,
                  }}
                  drag={dragEnabled}
                  key={id}
                  onPress={() => {
                    if (editing) {
                      setBench((current) =>
                        onBench
                          ? current.filter((item) => item !== id)
                          : [...current, id]
                      );
                    } else if (!changesOpen) {
                      return;
                    } else if (onPitch) {
                      setOutId((current) => toggleId(current, id));
                    } else if (now.available.has(id)) {
                      setInId((current) => toggleId(current, id));
                    }
                  }}
                  playerId={id}
                  pressed={pressed}
                />
              );
            })}
          </div>
          {!editing && bench.length === 0 ? (
            <p className="text-sm text-text-secondary">
              Banquillo vacío. Añade suplentes en «Editar once».
            </p>
          ) : null}
        </Section>
      </LineupDragRoot>

      {!editing && changesOpen ? (
        <div className="flex flex-col gap-2 rounded-md border border-border-secondary bg-bg-secondary p-3">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="min-w-0 rounded-sm border border-border-primary border-dashed bg-bg-primary p-2">
              <span className="block text-danger text-xs">↓ Sale</span>
              <span className="block truncate font-semibold">
                {outReady ? nameOf(outId) : "Toca el campo"}
              </span>
            </p>
            <p className="min-w-0 rounded-sm border border-border-primary border-dashed bg-bg-primary p-2">
              <span className="block text-text-brand text-xs">↑ Entra</span>
              <span className="block truncate font-semibold">
                {inReady ? nameOf(inId) : "Toca el banquillo"}
              </span>
            </p>
          </div>
          <Stepper
            label="Minuto del cambio"
            onStep={(step) =>
              setMinute(clamp(changeMinute + step, 1, REGULATION_END_MINUTE))
            }
            steps={[-5, -1, 1, 5]}
            value={`${changeMinute}'`}
          />
          <div className="flex gap-2">
            <Button
              className="h-11 flex-1"
              disabled={!canAddChange}
              onClick={() => addChange(inId)}
              type="button"
            >
              Anotar cambio
            </Button>
            <Button
              className="h-9"
              disabled={!outReady}
              onClick={() => addChange(null)}
              type="button"
              variant="outline"
            >
              Expulsión
            </Button>
          </div>
        </div>
      ) : null}
      {closedMessage ? (
        <p className="text-sm text-text-secondary">{closedMessage}</p>
      ) : null}

      <Section title={`Cambios · ${subs.length}`}>
        {subs.length === 0 ? (
          <p className="text-sm text-text-secondary">Sin cambios todavía.</p>
        ) : null}
        <ul>
          {subs.map((change, index) => (
            <li
              className="flex items-center gap-3 border-border-secondary border-t text-sm"
              key={`${change.playerOutId}-${change.minute}`}
            >
              <span className="w-9 font-semibold tabular-nums">
                {change.minute}'
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-x-3">
                <span className="text-danger">
                  ↓ {nameOf(change.playerOutId)}
                </span>
                <span
                  className={
                    change.playerInId
                      ? "text-text-brand"
                      : "text-text-secondary"
                  }
                >
                  {change.playerInId
                    ? `↑ ${nameOf(change.playerInId)}`
                    : "Expulsión"}
                </span>
              </span>
              {changesOpen ? (
                <Button
                  aria-label={`Borrar el cambio del minuto ${change.minute}`}
                  className="size-11"
                  onClick={() => {
                    setSubs((current) =>
                      current.filter((_, position) => position !== index)
                    );
                    setMessage(null);
                  }}
                  type="button"
                  variant="ghost"
                >
                  ✕
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      <div className="sticky bottom-0 z-10 flex flex-col gap-1 bg-bg-primary py-2">
        {changeError || message ? (
          <output className="block text-sm">{changeError ?? message}</output>
        ) : null}
        <Button
          className="h-9"
          disabled={
            pending ||
            starterIds.length !== STARTER_COUNT ||
            changeError !== null
          }
          onClick={save}
          type="button"
        >
          Guardar alineación
        </Button>
      </div>

      <Sheet
        onOpenChange={(open) => {
          if (!open) {
            setOpenSlot(null);
          }
        }}
        open={openSlot !== null}
      >
        <SheetContent className="max-h-[80dvh]" side="bottom">
          <SheetHeader>
            <SheetTitle>Puesto {(openSlot ?? 0) + 1}</SheetTitle>
          </SheetHeader>
          <ul className="overflow-y-auto px-4 pb-6">
            {openSlot !== null && slots[openSlot] ? (
              <li>
                <button
                  className="min-h-11 w-full text-left text-text-secondary"
                  onClick={() => choose(openSlot, null)}
                  type="button"
                >
                  Dejar libre
                </button>
              </li>
            ) : null}
            {props.players.map((player) => (
              <li className="border-border-secondary border-t" key={player.id}>
                <button
                  className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
                  onClick={() => choose(openSlot, player.id)}
                  type="button"
                >
                  <span className="truncate">{player.name}</span>
                  <span className="text-text-secondary text-xs">
                    {slots.includes(player.id) ? "Titular" : null}
                    {bench.includes(player.id) ? "Banquillo" : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>

      <LineupReport
        bench={bench}
        chip={chip}
        formation={formation}
        fullNameOf={(id) => playerOf(id)?.name ?? "Jugador"}
        heading={props.heading}
        slots={slots}
        startsAt={props.startsAt}
        timeZone={props.timeZone}
      />
    </div>
  );
}
