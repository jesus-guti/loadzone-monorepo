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
import { PlayerPhoto } from "./player-photo";
import { SessionSection } from "./session-section";
import { SheetActionBar } from "./sheet-action-bar";

type PlayerRecord = {
  readonly playerId: string;
  readonly playerName: string;
  readonly imageUrl: string | null;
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
    <div className="flex flex-1 flex-col gap-4">
      <SessionSection title="Asistencia">
        <section className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <div>
            <h4 className="font-medium text-sm text-text-primary">
              Minutos del equipo
            </h4>
            {record.sharedMinutes === null ? (
              <p className="text-text-tertiary text-xs">Sin registrar</p>
            ) : null}
          </div>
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
          {teamInvalid ? (
            <p className="w-full text-right text-danger text-xs">
              {SESSION_MINUTES_ERROR}
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-medium text-text-secondary text-xs uppercase tracking-wide">
              Jugadores
            </h4>
            {rows.length === 0 ? null : (
              <p className="text-text-tertiary text-xs">
                Vacío: igual que el equipo
              </p>
            )}
          </div>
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
                    className="flex flex-wrap items-center gap-2 py-1.5"
                    key={row.playerId}
                  >
                    <PlayerPhoto
                      imageUrl={row.imageUrl}
                      name={row.playerName}
                    />
                    <span
                      aria-hidden
                      className="@md:block hidden min-w-0 flex-1 truncate text-sm text-text-primary"
                    >
                      {row.playerName}
                    </span>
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
                        className="@md:w-28 min-w-0 @md:flex-none flex-1 text-xs data-[size=default]:h-9 md:data-[size=default]:h-8"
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
                    ) : null}
                    {tooLong ? (
                      <p className="w-full text-right text-danger text-xs">
                        Escribe entre 0 y 300 minutos.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </SessionSection>

      {children}

      <SheetActionBar>
        {error ? (
          <p className="text-danger text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          className="h-9 @2xl:w-auto w-full @2xl:min-w-48"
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
