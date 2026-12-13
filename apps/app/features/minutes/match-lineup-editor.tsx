"use client";

import { Button } from "@repo/design-system/components/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@repo/design-system/components/sheet";
import { cn } from "@repo/design-system/lib/utils";
import { type ReactElement, type ReactNode, useState } from "react";
import { saveMatchLineup } from "./actions";
import {
  FORMATION_LABEL,
  FORMATIONS,
  type Formation,
  minutesPlayedByPlayer,
  type SubstitutionInput,
} from "./derive";
import {
  assignSlot,
  pitchState,
  STARTER_COUNT,
  shortName,
  substitutionError,
  toSlots,
} from "./lineup";
import { Pitch, type PlayerChip } from "./pitch";

export type PlayerOption = { readonly id: string; readonly name: string };

export type MatchLineupEditorProps = {
  readonly sessionId: string;
  readonly players: readonly PlayerOption[];
  readonly initialFormation: Formation;
  readonly initialStarters: readonly string[];
  readonly initialBench: readonly string[];
  readonly initialExtraTime: boolean;
  readonly initialStoppage: readonly [number, number, number, number];
  readonly initialSubs: readonly SubstitutionInput[];
};

const STOPPAGE_LABELS = ["1ª parte", "2ª parte", "Prórroga 1", "Prórroga 2"];
const DEFAULT_CHANGE_MINUTE = 60;
const MAX_STOPPAGE = 20;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toggleId(id: string): (current: string | null) => string | null {
  return (current) => (current === id ? null : id);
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
  const [formation, setFormation] = useState<Formation>(props.initialFormation);
  const [slots, setSlots] = useState(() =>
    toSlots(
      props.initialStarters,
      new Set(props.players.map((player) => player.id))
    )
  );
  const [bench, setBench] = useState<string[]>(() =>
    props.initialBench.filter((id) =>
      props.players.some((player) => player.id === id)
    )
  );
  const [subs, setSubs] = useState<SubstitutionInput[]>([...props.initialSubs]);
  const [extraTime, setExtraTime] = useState(props.initialExtraTime);
  const [stops, setStops] = useState<number[]>([...props.initialStoppage]);
  const [editing, setEditing] = useState(
    () => slots.filter(Boolean).length < STARTER_COUNT
  );
  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const [outId, setOutId] = useState<string | null>(null);
  const [inId, setInId] = useState<string | null>(null);
  const [minute, setMinute] = useState(DEFAULT_CHANGE_MINUTE);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const starterIds = slots.filter((id): id is string => id !== null);
  const lineup = { starterIds, benchIds: bench, substitutions: subs };
  const played = minutesPlayedByPlayer({
    ...lineup,
    extraTime,
    stoppageFirst: stops[0] ?? 0,
    stoppageSecond: stops[1] ?? 0,
    stoppageExtraFirst: stops[2] ?? 0,
    stoppageExtraSecond: stops[3] ?? 0,
  });
  const changeError = substitutionError(lineup);
  const lastMinute = extraTime ? 120 : 90;
  const changeMinute = Math.min(minute, lastMinute);
  // The composer only offers what is legal once the changes up to its minute happened.
  const now = pitchState({
    ...lineup,
    substitutions: subs.filter((change) => change.minute <= changeMinute),
  });
  const outReady = outId !== null && now.onPitch.has(outId);
  const inReady = inId !== null && now.available.has(inId);

  const nameOf = (id: string): string =>
    shortName(
      props.players.find((player) => player.id === id)?.name ?? "Jugador"
    );

  function chip(id: string): PlayerChip {
    const left = subs.find((change) => change.playerOutId === id);
    const came = subs.find((change) => change.playerInId === id);
    const marks = [
      came ? `↑${came.minute}'` : null,
      left ? `↓${left.minute}'` : null,
    ].filter(Boolean);
    return {
      label: nameOf(id),
      detail: marks.length > 0 ? marks.join(" ") : `${played[id] ?? 0}'`,
    };
  }

  const canAddChange = outReady && inReady;
  const stoppageLabels = STOPPAGE_LABELS.slice(0, extraTime ? 4 : 2);

  function stepStoppage(index: number, step: number): void {
    setStops((current) =>
      current.map((value, position) => {
        if (position !== index) {
          return value;
        }
        return clamp(value + step, 0, MAX_STOPPAGE);
      })
    );
  }

  function describeBenchCell(id: string) {
    const onBench = bench.includes(id);
    // A substitute on the pitch is picked here to leave again.
    const onPitch = !editing && now.onPitch.has(id);
    const outPicked = onPitch && outId === id;
    let selected = inReady && inId === id;
    let detail = chip(id).detail;
    if (editing) {
      selected = onBench;
      detail = onBench ? "Banquillo" : "Fuera";
    }
    return {
      onBench,
      onPitch,
      outPicked,
      selected,
      pressed: selected || outPicked,
      detail,
    };
  }

  function addChange(playerInId: string | null): void {
    if (!outReady) {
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

  function choose(playerId: string | null): void {
    if (openSlot === null) {
      return;
    }
    setSlots((current) => assignSlot(current, openSlot, playerId));
    setBench((current) => current.filter((id) => id !== playerId));
    setOpenSlot(null);
  }

  async function save(): Promise<void> {
    setPending(true);
    const result = await saveMatchLineup({
      sessionId: props.sessionId,
      formation,
      starterIds,
      benchIds: bench,
      extraTime,
      stoppageFirst: stops[0] ?? 0,
      stoppageSecond: stops[1] ?? 0,
      stoppageExtraFirst: stops[2] ?? 0,
      stoppageExtraSecond: stops[3] ?? 0,
      substitutions: subs,
    });
    setPending(false);
    setMessage(
      result.success ? "Alineación guardada" : (result.error ?? "Error")
    );
  }

  const outsideEleven = props.players.filter(
    (player) => !slots.includes(player.id)
  );
  const benchCandidates = editing
    ? outsideEleven.map((player) => player.id)
    : bench;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <select
          aria-label="Sistema de juego"
          className="h-11 rounded-sm border border-border-secondary bg-bg-primary px-3 font-semibold"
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
          className="h-11"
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

      <Pitch
        chip={chip}
        formation={formation}
        onSlot={(index) => {
          if (editing) {
            setOpenSlot(index);
            return;
          }
          const id = slots[index] ?? null;
          if (id === null) {
            setOpenSlot(index);
          } else if (now.onPitch.has(id)) {
            setOutId(toggleId(id));
          }
        }}
        selectedId={outReady ? outId : null}
        slots={slots}
      />

      <Section title={`Banquillo · ${bench.length}`}>
        {editing ? (
          <p className="text-sm text-text-secondary">
            Toca un puesto para elegir titular. Marca aquí quién va al
            banquillo.
          </p>
        ) : null}
        <div className="grid grid-cols-3 gap-1.5">
          {benchCandidates.map((id) => {
            const cell = describeBenchCell(id);
            return (
              <button
                aria-pressed={cell.pressed}
                className={cn(
                  "flex min-h-13 min-w-0 flex-col items-center justify-center rounded-sm border border-border-secondary px-1 text-sm",
                  cell.selected
                    ? "border-brand bg-brand text-brand-foreground"
                    : null,
                  cell.outPicked ? "bg-text-primary text-bg-primary" : null
                )}
                key={id}
                onClick={() => {
                  if (editing) {
                    setBench((current) =>
                      cell.onBench
                        ? current.filter((item) => item !== id)
                        : [...current, id]
                    );
                  } else if (cell.onPitch) {
                    setOutId(toggleId(id));
                  } else if (now.available.has(id)) {
                    setInId(toggleId(id));
                  }
                }}
                type="button"
              >
                <span className="w-full truncate font-medium">
                  {nameOf(id)}
                </span>
                <span className="text-[11px] opacity-75">{cell.detail}</span>
              </button>
            );
          })}
        </div>
        {!editing && bench.length === 0 ? (
          <p className="text-sm text-text-secondary">
            Banquillo vacío. Añade suplentes en «Editar once».
          </p>
        ) : null}
      </Section>

      {editing ? null : (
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
              setMinute(clamp(changeMinute + step, 1, lastMinute))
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
              className="h-11"
              disabled={!outReady}
              onClick={() => addChange(null)}
              type="button"
              variant="outline"
            >
              Expulsión
            </Button>
          </div>
        </div>
      )}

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
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Descuento">
        {stoppageLabels.map((label, index) => (
          <div
            className="flex items-center justify-between border-border-secondary border-t pt-2 text-sm"
            key={label}
          >
            {label}
            <Stepper
              label={`Descuento ${label}`}
              onStep={(step) => stepStoppage(index, step)}
              steps={[-1, 1]}
              value={`${stops[index] ?? 0}`}
            />
          </div>
        ))}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            checked={extraTime}
            onChange={(event) => setExtraTime(event.target.checked)}
            type="checkbox"
          />
          Prórroga
        </label>
      </Section>

      <div className="sticky bottom-0 z-10 flex flex-col gap-1 bg-bg-primary py-2">
        {changeError || message ? (
          <output className="block text-sm">{changeError ?? message}</output>
        ) : null}
        <Button
          className="h-11"
          disabled={
            pending ||
            starterIds.length !== STARTER_COUNT ||
            changeError !== null
          }
          onClick={() => {
            save().catch(() => {
              setPending(false);
              setMessage("Error");
            });
          }}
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
                  onClick={() => choose(null)}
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
                  onClick={() => choose(player.id)}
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
    </div>
  );
}
