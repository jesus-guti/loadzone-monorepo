"use client";

import { InfoIcon, WarningIcon } from "@phosphor-icons/react/ssr";
import { deriveExternalLoadMetrics } from "@repo/database/external-load-metrics";
import { Badge } from "@repo/design-system/components/badge";
import { Button } from "@repo/design-system/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/design-system/components/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { toast } from "@repo/design-system/components/sonner";
import { type ReactElement, type RefObject, useState } from "react";
import {
  type CatapultPreview,
  importCatapult,
} from "../actions/catapult-actions";
import {
  formatOneDecimal,
  formatTwoDecimals,
  playerCount,
} from "../external-load-format";
import {
  isSessionMinutes,
  SESSION_MINUTES_ERROR,
  SESSION_MINUTES_MAX,
  SESSION_MINUTES_MIN,
} from "../session-duration";
import { MinutesStepper } from "./minutes-stepper";

const LEAVE_OUT = "leave-out";
const SAVE_FAILED =
  "No se pudo importar la carga externa. Vuelve a intentarlo.";
const NO_MINUTES =
  "Sin minutos en esta sesión. Escríbelos o deja fuera al jugador.";
const DUPLICATED = "Este jugador ya está emparejado con otro nombre.";

const CSV_DATE = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

type CsvPlayer = CatapultPreview["players"][number];

type Choice = {
  readonly playerId: string | null;
  readonly minutes: number | null;
};

function formatDate(ymd: string): string {
  return CSV_DATE.format(new Date(`${ymd}T00:00:00Z`));
}

function previewNotices({
  csv,
  session,
  replacedPlayers,
  assumedMinutes,
}: CatapultPreview) {
  const notices: {
    readonly key: string;
    readonly Icon: typeof WarningIcon;
    readonly text: string;
  }[] = [];
  const sameTitle =
    csv.title.trim().localeCompare(session.title.trim(), "es", {
      sensitivity: "base",
    }) === 0;
  if (!sameTitle) {
    notices.push({
      key: "title",
      Icon: WarningIcon,
      text: `El título del CSV («${csv.title}») no coincide con el de la sesión («${session.title}»).`,
    });
  }
  if (csv.date !== session.date) {
    notices.push({
      key: "date",
      Icon: WarningIcon,
      text: `La fecha del CSV (${formatDate(csv.date)}) no coincide con la de la sesión (${formatDate(session.date)}).`,
    });
  }
  if (replacedPlayers > 0) {
    notices.push({
      key: "replace",
      Icon: WarningIcon,
      text: `Esta sesión ya tiene una importación de Catapult con ${playerCount(replacedPlayers)}. Al confirmar se sustituye, también sus minutos.`,
    });
  }
  if (assumedMinutes !== null) {
    notices.push({
      key: "minutes",
      Icon: InfoIcon,
      text:
        session.type === "MATCH"
          ? `Este partido no tiene alineación guardada. Se proponen ${assumedMinutes} minutos: corrige a quien no jugó entero.`
          : `Esta sesión no tiene minutos registrados. Se proponen ${assumedMinutes}: corrige a quien no la hizo entera.`,
    });
  }
  return notices;
}

function minutesProblem({ playerId, minutes }: Choice): string | null {
  if (playerId === null || isSessionMinutes(minutes)) {
    return null;
  }
  return minutes === null ? NO_MINUTES : SESSION_MINUTES_ERROR;
}

function matchLabel(player: CsvPlayer, playerId: string | null): string {
  if (playerId === null) {
    return "Sin emparejar";
  }
  if (playerId !== player.suggestedPlayerId) {
    return "Elegido";
  }
  return player.status === "confirmed" ? "Alias confirmado" : "Propuesto";
}

function Rates({
  player,
  minutes,
}: {
  readonly player: CsvPlayer;
  readonly minutes: number;
}): ReactElement | null {
  const metrics = deriveExternalLoadMetrics(
    player.splits.map((split) => ({
      ...split,
      teamSessionId: "preview",
      playerId: player.csvName,
      minutesPlayed: minutes,
    }))
  ).get(player.csvName);
  if (!metrics) {
    return null;
  }
  return (
    <p className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1 text-text-secondary text-xs tabular-nums">
      <span>{formatOneDecimal.format(metrics.metersPerMinute)} m/min</span>
      <span>
        {formatTwoDecimals.format(metrics.playerLoadPerMinute)} Player Load/min
      </span>
      <span>{formatOneDecimal.format(metrics.hsrMetersPerMinute)} HSR/min</span>
      {metrics.sampleLabel === null ? null : (
        <Badge className="text-text-secondary" variant="outline">
          Muestra corta
        </Badge>
      )}
    </p>
  );
}

export function CatapultImportDialog({
  sessionId,
  csv,
  preview,
  open,
  onClose,
  finalFocus,
}: {
  readonly sessionId: string;
  readonly csv: string;
  readonly preview: CatapultPreview;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly finalFocus: RefObject<HTMLButtonElement | null>;
}): ReactElement {
  const proposed = new Map(
    preview.roster.map((player) => [player.id, player.minutesPlayed])
  );

  function choose(playerId: string | null): Choice {
    return {
      playerId,
      minutes: playerId === null ? null : (proposed.get(playerId) ?? null),
    };
  }

  const [choices, setChoices] = useState<Readonly<Record<string, Choice>>>(() =>
    Object.fromEntries(
      preview.players.map((player) => [
        player.csvName,
        choose(player.suggestedPlayerId),
      ])
    )
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = [
    { value: LEAVE_OUT, label: "Dejar fuera" },
    ...preview.roster.map((player) => ({
      value: player.id,
      label: player.name,
    })),
  ];
  const rows = preview.players.map((player) => {
    const choice = choices[player.csvName];
    const { playerId, minutes } = choice;
    const duplicated =
      playerId !== null &&
      Object.values(choices).filter((other) => other.playerId === playerId)
        .length > 1;
    const minutesError = minutesProblem(choice);
    return { player, playerId, minutes, duplicated, minutesError };
  });
  const players = rows.flatMap(({ player, playerId, minutes }) =>
    playerId !== null && isSessionMinutes(minutes)
      ? [{ csvName: player.csvName, playerId, minutesPlayed: minutes }]
      : []
  );
  const included = rows.filter((row) => row.playerId !== null).length;
  const leftOut = rows.length - included;
  const invalid = rows.some(
    (row) => row.duplicated || row.minutesError !== null
  );
  const notices = previewNotices(preview);

  function blockedReason(): string | null {
    if (included === 0) {
      return "Empareja al menos un jugador para importar.";
    }
    return invalid ? "Corrige las filas marcadas para importar." : null;
  }
  const reason = blockedReason();

  function update(csvName: string, choice: Choice): void {
    setChoices((current) => ({ ...current, [csvName]: choice }));
  }

  function pick(csvName: string, value: string | null): void {
    update(csvName, choose(value === LEAVE_OUT ? null : value));
  }

  async function confirm(): Promise<void> {
    setPending(true);
    setError(null);
    try {
      const result = await importCatapult({ sessionId, csv, players });
      if (result.success) {
        toast.success(
          `Carga externa importada: ${playerCount(players.length)}`
        );
        onClose();
      } else {
        setError(result.error);
      }
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!(next || pending)) {
          onClose();
        }
      }}
      open={open}
    >
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 bg-bg-primary text-text-primary sm:max-w-4xl"
        finalFocus={finalFocus}
        showCloseButton={false}
      >
        <DialogHeader className="gap-1.5 border-border-tertiary border-b">
          <DialogTitle>Importar Catapult</DialogTitle>
          <DialogDescription className="break-words text-text-secondary">
            {preview.csv.title} · {formatDate(preview.csv.date)}
          </DialogDescription>
        </DialogHeader>

        <div className="@container min-h-0 flex-1 overflow-y-auto">
          {notices.length === 0 ? null : (
            <div className="flex flex-col gap-2 border-border-tertiary border-b p-4">
              {notices.map(({ key, Icon, text }) => (
                <p
                  className="flex items-start gap-2 break-words text-text-primary text-xs"
                  key={key}
                >
                  <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0">{text}</span>
                </p>
              ))}
            </div>
          )}
          <ul className="divide-y divide-border-tertiary">
            {rows.map(
              ({ player, playerId, minutes, duplicated, minutesError }) => (
                <li
                  className="grid @2xl:grid-cols-[minmax(0,1fr)_14rem_11rem] grid-cols-1 @2xl:items-center gap-2 px-4 py-3"
                  key={player.csvName}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="min-w-0 break-words font-medium text-sm">
                      {player.csvName}
                    </span>
                    <Badge className="text-text-secondary" variant="outline">
                      {matchLabel(player, playerId)}
                    </Badge>
                  </div>
                  <Select
                    disabled={pending}
                    items={options}
                    onValueChange={(value) => pick(player.csvName, value)}
                    value={playerId ?? LEAVE_OUT}
                  >
                    <SelectTrigger
                      aria-invalid={duplicated}
                      aria-label={`Jugador para ${player.csvName}`}
                      className="w-full min-w-0 text-xs data-[size=default]:h-9 md:data-[size=default]:h-8"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {playerId === null ? null : (
                    <div>
                      <MinutesStepper
                        disabled={pending}
                        invalid={minutesError !== null}
                        label={`Minutos de ${player.csvName}`}
                        max={SESSION_MINUTES_MAX}
                        min={SESSION_MINUTES_MIN}
                        onChange={(value) =>
                          update(player.csvName, { playerId, minutes: value })
                        }
                        placeholder={0}
                        size="compact"
                        value={minutes}
                      />
                    </div>
                  )}
                  {playerId !== null && isSessionMinutes(minutes) ? (
                    <Rates minutes={minutes} player={player} />
                  ) : null}
                  {duplicated ? (
                    <p className="col-span-full text-danger text-xs">
                      {DUPLICATED}
                    </p>
                  ) : null}
                  {minutesError ? (
                    <p className="col-span-full text-danger text-xs">
                      {minutesError}
                    </p>
                  ) : null}
                </li>
              )
            )}
          </ul>
        </div>

        <DialogFooter className="flex-col border-border-tertiary border-t bg-bg-secondary sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p aria-live="polite" className="text-text-secondary text-xs">
              <span className="tabular-nums">
                {included} de {rows.length}{" "}
                {included === 1 ? "se importa" : "se importan"}
                {leftOut > 0
                  ? ` · ${leftOut} ${leftOut === 1 ? "queda" : "quedan"} fuera`
                  : null}
              </span>
              {reason ? <span className="block">{reason}</span> : null}
            </p>
            {error ? (
              <p className="text-danger text-xs" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              className="h-9 md:h-8"
              disabled={pending}
              onClick={onClose}
              type="button"
              variant="secondary"
            >
              Cancelar
            </Button>
            <Button
              className="h-9 md:h-8"
              disabled={pending || reason !== null}
              onClick={confirm}
              type="button"
            >
              {pending ? "Importando…" : "Confirmar importación"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
