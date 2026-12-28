import {
  deriveExternalLoadMetrics,
  MIN_COMPARISON_MINUTES,
} from "@repo/database/external-load-metrics";
import { Badge } from "@repo/design-system/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import type { ReactElement } from "react";
import {
  formatOneDecimal,
  formatSignedPoints,
  formatTwoDecimals,
  playerCount,
} from "../external-load-format";
import {
  fullSessionMinutes,
  type SessionDurationType,
} from "../session-duration";
import { CatapultImportButton } from "./catapult-import-button";

export type ExternalLoadRow = {
  readonly playerId: string;
  readonly split: string;
  readonly minutesPlayed: number;
  readonly distanceM: number;
  readonly hsrM: number;
  readonly playerLoad: number;
  readonly accelerationsOver3: number;
  readonly hsrZones: readonly number[];
  readonly player: { readonly name: string };
};

const ZONES = new Intl.ListFormat("es-ES", { type: "conjunction" });

const RATE_COLUMNS = [
  "Min",
  "m/min",
  "Player Load/min",
  "HSR/min",
  "Acel. >3/min",
];

const COMPARISON_COLUMNS = [
  "% HSR",
  "Acel. >3",
  "Caída 2.ª mitad",
  "vs. equipo",
];

const EMPTY = "—";

function percent(value: number | null): string {
  return value === null ? EMPTY : `${formatOneDecimal.format(value)} %`;
}

function points(value: number | null): string {
  return value === null ? EMPTY : `${formatSignedPoints.format(value)} pts`;
}

function PlayerTable({
  label,
  columns,
  players,
}: {
  readonly label: string;
  readonly columns: readonly string[];
  readonly players: readonly {
    readonly id: string;
    readonly name: string;
    readonly short: boolean;
    readonly cells: readonly string[];
  }[];
}): ReactElement {
  return (
    <Table aria-label={label} className="tabular-nums">
      <TableHeader>
        <TableRow>
          <TableHead className="sticky left-0 z-10 bg-bg-primary" scope="col">
            Jugador
          </TableHead>
          {columns.map((column) => (
            <TableHead
              className="whitespace-normal text-right"
              key={column}
              scope="col"
            >
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map(({ id, name, short, cells }) => (
          <TableRow key={id}>
            <th
              className="sticky left-0 z-10 min-w-28 max-w-40 break-words bg-bg-primary p-2 text-left font-medium text-text-primary"
              scope="row"
            >
              {name}
              {short ? (
                <Badge
                  className="mt-1 flex text-text-secondary"
                  variant="outline"
                >
                  Muestra corta
                </Badge>
              ) : null}
            </th>
            {columns.map((column, index) => (
              <TableCell className="text-right" key={column}>
                {cells[index]}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ExternalLoadResult({
  sessionId,
  fullMinutes,
  rows,
}: {
  readonly sessionId: string;
  readonly fullMinutes: number;
  readonly rows: readonly ExternalLoadRow[];
}): ReactElement {
  const metrics = deriveExternalLoadMetrics(
    rows.map((row) => ({ ...row, teamSessionId: sessionId }))
  );
  const totals = rows.filter((row) => row.split === "all");
  const partial = totals.filter(
    (row) => row.minutesPlayed < fullMinutes
  ).length;
  const zones = ZONES.format((totals[0]?.hsrZones ?? []).map(String));
  const players = totals.flatMap(({ playerId, minutesPlayed, player }) => {
    const derived = metrics.get(playerId);
    return derived
      ? [{ id: playerId, name: player.name, minutesPlayed, derived }]
      : [];
  });
  const rates = players.map(({ id, name, minutesPlayed, derived }) => ({
    id,
    name,
    short: derived.sampleLabel !== null,
    cells: [
      String(minutesPlayed),
      formatOneDecimal.format(derived.metersPerMinute),
      formatTwoDecimals.format(derived.playerLoadPerMinute),
      formatOneDecimal.format(derived.hsrMetersPerMinute),
      formatTwoDecimals.format(derived.accelerationsOver3PerMinute),
    ],
  }));
  const comparisons = players.flatMap(({ id, name, derived }) =>
    derived.sampleLabel === null
      ? [
          {
            id,
            name,
            short: false,
            cells: [
              percent(derived.hsrPercent),
              String(derived.accelerationsOver3),
              percent(derived.secondHalfDropPercent),
              points(derived.dropVsTeamPoints),
            ],
          },
        ]
      : []
  );

  return (
    <>
      <div className="flex flex-col gap-0.5 text-text-secondary text-xs">
        <p className="tabular-nums">
          {playerCount(totals.length)}{" "}
          {totals.length === 1 ? "emparejado" : "emparejados"} · pulso ignorado
          · {partial} con minutos parciales
        </p>
        <p>
          Zonas de velocidad de Catapult: HSR suma las zonas {zones}. El CSV no
          incluye los umbrales.
        </p>
      </div>
      <PlayerTable
        columns={RATE_COLUMNS}
        label="Carga externa por minuto"
        players={rates}
      />
      {comparisons.length === 0 ? null : (
        <>
          <h3 className="mt-2 font-medium text-text-primary text-xs">
            Con {MIN_COMPARISON_MINUTES} minutos o más
          </h3>
          <PlayerTable
            columns={COMPARISON_COLUMNS}
            label="Comparación entre mitades"
            players={comparisons}
          />
          <p className="text-text-tertiary text-xs">
            La caída compara la distancia de las dos mitades de la grabación de
            cada jugador, no las partes del partido.
          </p>
        </>
      )}
    </>
  );
}

export function ExternalLoadSection({
  sessionId,
  type,
  cancelled,
  sharedMinutes,
  rows,
}: {
  readonly sessionId: string;
  readonly type: SessionDurationType;
  readonly cancelled: boolean;
  readonly sharedMinutes: number | null;
  readonly rows: readonly ExternalLoadRow[];
}): ReactElement | null {
  if (cancelled && rows.length === 0) {
    return null;
  }
  const fullMinutes = fullSessionMinutes({ type, sharedMinutes });

  return (
    <section
      aria-labelledby="external-load-heading"
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          className="font-medium text-sm text-text-primary"
          id="external-load-heading"
        >
          Carga externa
        </h2>
        {cancelled ? null : (
          <div className="print:hidden">
            <CatapultImportButton sessionId={sessionId} />
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-text-secondary">
          Sin datos. Importa el CSV de Catapult para rellenarla.
        </p>
      ) : (
        <ExternalLoadResult
          fullMinutes={fullMinutes}
          rows={rows}
          sessionId={sessionId}
        />
      )}
    </section>
  );
}
