"use client";

import type { AttendanceStatus } from "@repo/database";
import { Button } from "@repo/design-system/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { toast } from "@repo/design-system/components/sonner";
import { type ReactElement, type ReactNode, useState } from "react";
import { saveTrainingRecord } from "../actions/session-actions";
import {
  isSessionMinutes,
  SESSION_MINUTES_ERROR,
  SESSION_MINUTES_MAX,
  SESSION_MINUTES_MIN,
} from "../session-duration";
import { MinutesStepper } from "./minutes-stepper";
import { SheetActionBar } from "./sheet-action-bar";

type PlayerRecord = {
  readonly playerId: string;
  readonly playerName: string;
  readonly status: AttendanceStatus;
  /** Null when the player trained the team minutes. */
  readonly minutesPlayed: number | null;
};

export type TrainingRecord = {
  /** Logged team minutes. */
  readonly sharedMinutes: number | null;
  readonly openingMinutes: number;
  /** The real instant of the start, not the stored wall clock. */
  readonly startsAt: string;
  readonly players: readonly PlayerRecord[];
};

const STATUS_OPTIONS: readonly {
  readonly value: AttendanceStatus;
  readonly label: string;
}[] = [
  { value: "PENDING", label: "Pendiente" },
  { value: "PRESENT", label: "Presente" },
  { value: "ABSENT", label: "Ausente" },
  { value: "LATE", label: "Tarde" },
  { value: "EXCUSED", label: "Justificado" },
];

const SAVE_FAILED = "No se pudo guardar la sesión. Vuelve a intentarlo.";

function didNotTrain(status: AttendanceStatus): boolean {
  return status === "ABSENT" || status === "EXCUSED";
}

export function TrainingRecordForm({
  sessionId,
  record,
  children,
}: {
  readonly sessionId: string;
  readonly record: TrainingRecord;
  /** Shown after the players, above the save bar. */
  readonly children?: ReactNode;
}): ReactElement {
  const [team, setTeam] = useState<number | null>(record.openingMinutes);
  const [teamTouched, setTeamTouched] = useState(false);
  const [rows, setRows] = useState(record.players);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const teamInvalid = !isSessionMinutes(team);
  const playerInvalid = rows.some(
    (row) =>
      !didNotTrain(row.status) && (row.minutesPlayed ?? 0) > SESSION_MINUTES_MAX
  );

  function updateRow(playerId: string, patch: Partial<PlayerRecord>): void {
    setRows((current) =>
      current.map((row) =>
        row.playerId === playerId ? { ...row, ...patch } : row
      )
    );
  }

  function fail(message: string): void {
    setError(message);
    toast.error(message);
  }

  async function save(): Promise<void> {
    const saved = rows.map((row) => ({
      ...row,
      minutesPlayed:
        didNotTrain(row.status) || row.minutesPlayed === team
          ? null
          : row.minutesPlayed,
    }));
    const started = Date.now() >= new Date(record.startsAt).getTime();
    setPending(true);
    setError(null);
    try {
      const result = await saveTrainingRecord({
        sessionId,
        sharedMinutes: started || teamTouched ? team : null,
        players: saved.map(({ playerId, status, minutesPlayed }) => ({
          playerId,
          status,
          minutesPlayed,
        })),
      });
      if (result.success) {
        setRows(saved);
        toast.success("Sesión guardada");
      } else {
        fail(result.error ?? SAVE_FAILED);
      }
    } catch {
      fail(SAVE_FAILED);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <section className="flex flex-col items-center gap-2">
        <h2 className="font-semibold text-base text-text-primary">
          Minutos del equipo
        </h2>
        <MinutesStepper
          disabled={pending}
          invalid={teamInvalid}
          label="Minutos del equipo"
          max={SESSION_MINUTES_MAX}
          min={SESSION_MINUTES_MIN}
          onChange={(value) => {
            setTeam(value);
            setTeamTouched(true);
          }}
          placeholder={record.openingMinutes}
          size="large"
          value={team}
        />
        {record.sharedMinutes === null ? (
          <p className="text-sm text-text-secondary">Sin registrar</p>
        ) : null}
        {teamInvalid ? (
          <p className="text-danger text-sm">{SESSION_MINUTES_ERROR}</p>
        ) : null}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold text-base text-text-primary">Jugadores</h2>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-secondary">
            No hay jugadores en este equipo.
          </p>
        ) : (
          <ul className="divide-y divide-border-tertiary">
            {rows.map((row) => {
              const trains = !didNotTrain(row.status);
              const minutes = trains ? row.minutesPlayed : null;
              const isException = minutes === null ? false : minutes !== team;
              const tooLong = (minutes ?? 0) > SESSION_MINUTES_MAX;
              return (
                <li
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                  key={row.playerId}
                >
                  <p className="min-w-0 flex-1 truncate font-medium text-sm text-text-primary">
                    {row.playerName}
                  </p>
                  <Select
                    disabled={pending}
                    items={STATUS_OPTIONS}
                    onValueChange={(value) => {
                      const option = STATUS_OPTIONS.find(
                        (candidate) => candidate.value === value
                      );
                      if (option) {
                        updateRow(row.playerId, { status: option.value });
                      }
                    }}
                    value={row.status}
                  >
                    <SelectTrigger
                      aria-label={`Estado de ${row.playerName}`}
                      className="w-32 data-[size=default]:h-11"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {trains ? (
                    <div className="flex @2xl:w-auto w-full justify-end">
                      <MinutesStepper
                        disabled={pending}
                        emphasized={isException}
                        invalid={tooLong}
                        label={`Minutos de ${row.playerName}`}
                        max={SESSION_MINUTES_MAX}
                        min={0}
                        onChange={(value) =>
                          updateRow(row.playerId, { minutesPlayed: value })
                        }
                        placeholder={team ?? record.openingMinutes}
                        size="compact"
                        value={row.minutesPlayed}
                      />
                    </div>
                  ) : null}
                  {isException ? (
                    <div className="flex w-full justify-end">
                      <Button
                        aria-label={`Igual que el equipo: ${row.playerName}`}
                        className="h-11"
                        disabled={pending}
                        onClick={() =>
                          updateRow(row.playerId, { minutesPlayed: null })
                        }
                        type="button"
                        variant="link"
                      >
                        Igual que el equipo
                      </Button>
                    </div>
                  ) : null}
                  {tooLong ? (
                    <p className="w-full text-right text-danger text-sm">
                      Escribe entre 0 y 300 minutos.
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {children}

      <SheetActionBar>
        {error ? (
          <p className="text-danger text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          className="h-11 @2xl:w-auto w-full @2xl:min-w-48"
          disabled={pending || teamInvalid || playerInvalid}
          onClick={save}
          type="button"
        >
          {pending ? "Guardando…" : "Guardar"}
        </Button>
      </SheetActionBar>
    </div>
  );
}
