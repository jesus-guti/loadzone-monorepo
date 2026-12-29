"use client";

import {
  CaretDownIcon,
  CaretUpIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";
import { SortableTableHead, useSortedRows } from "@/components/sortable-table";
import {
  LEVEL_THRESHOLDS,
  type LoadDay,
  type LoadIndices,
  type LoadLevel,
  type LoadSummary,
  type MicrocycleComparison,
  type PlayerComparison,
} from "./comparison";
import type { DayColumn } from "./microcycles";

const TEAM_NAME = "Media del equipo";
const [, , LOWEST_THRESHOLD] = LEVEL_THRESHOLDS;

const LEVELS: Record<
  LoadLevel,
  {
    readonly name: string;
    readonly title: string;
    readonly description: string;
    readonly tone: string;
  }
> = {
  red: {
    name: "Rojo",
    title: "Máxima",
    description: "carga máxima",
    tone: "bg-danger/20 ring-danger",
  },
  orange: {
    name: "Naranja",
    title: "Elevada",
    description: "carga elevada",
    tone: "bg-warning/20 ring-warning",
  },
  yellow: {
    name: "Amarillo",
    title: "Precaución",
    description: "precaución",
    tone: "bg-premium/20 ring-premium",
  },
  green: {
    name: "Verde",
    title: "Sin alerta",
    description: "sin alerta",
    tone: "bg-success/20 ring-success",
  },
};

type MetricKey = "total" | "mean" | "deviation" | "monotony" | "strain";
type SortKey = "name" | MetricKey;

type MetricColumn = {
  readonly key: MetricKey;
  readonly label: string;
  readonly title?: string;
  readonly digits: number;
  readonly value: (summary: LoadSummary) => number | null;
};

const TOTAL_COLUMN: MetricColumn = {
  key: "total",
  label: "Carga semanal (UA)",
  digits: 0,
  value: (summary) => summary.total,
};

const METRIC_COLUMNS: readonly MetricColumn[] = [
  TOTAL_COLUMN,
  {
    key: "mean",
    label: "Carga media",
    digits: 0,
    value: (summary) => summary.mean,
  },
  {
    key: "deviation",
    label: "Desviación estándar",
    digits: 0,
    value: (summary) => summary.deviation,
  },
  {
    key: "monotony",
    label: "IM",
    title: "Media / desviación estándar",
    digits: 2,
    value: ({ indices }) =>
      indices.kind === "calculable" ? indices.monotony : null,
  },
  {
    key: "strain",
    label: "IFA",
    title: "Carga semanal × IM",
    digits: 0,
    value: ({ indices }) =>
      indices.kind === "calculable" ? indices.strain : null,
  },
];

function formatNumber(value: number, digits: number): string {
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatShort(value: number): string {
  return new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(
    value
  );
}

function sortValue(
  row: PlayerComparison,
  key: SortKey
): string | number | null {
  if (key === "name") {
    return row.name;
  }
  const column = METRIC_COLUMNS.find((candidate) => candidate.key === key);
  return column?.value(row.summary) ?? null;
}

function indicesReason(indices: LoadIndices): string {
  if (indices.kind === "not-calculable") {
    return indices.reason === "few-records"
      ? "Índices no calculables: hacen falta al menos dos registros"
      : "Índices no calculables: todas las cargas son iguales (desviación 0)";
  }
  const level = LEVELS[indices.level];
  const prefix = `${level.name} · ${level.title}:`;
  const reached = LEVEL_THRESHOLDS.find(
    (threshold) => threshold.level === indices.level
  );
  if (!reached) {
    return `${prefix} IM por debajo de ${formatShort(LOWEST_THRESHOLD.monotony)} e IFA por debajo de ${formatNumber(LOWEST_THRESHOLD.strain, 0)}`;
  }
  const conditions: string[] = [];
  if (indices.monotony >= reached.monotony) {
    conditions.push(
      `IM ${formatNumber(indices.monotony, 2)} ≥ ${formatShort(reached.monotony)}`
    );
  }
  if (indices.strain >= reached.strain) {
    conditions.push(
      `IFA ${formatNumber(indices.strain, 0)} ≥ ${formatNumber(reached.strain, 0)}`
    );
  }
  return `${prefix} ${conditions.join(" · ")}`;
}

function excludedDaysNote(days: readonly LoadDay[]): string | null {
  const excluded = days.filter(
    (day) => day.kind === "missing" || day.kind === "no-minutes"
  ).length;
  if (excluded === 0) {
    return null;
  }
  const noun = excluded === 1 ? "día" : "días";
  return `${excluded} ${noun} sin registro fuera del cálculo`;
}

function TrafficLight({
  indices,
  subject,
  children,
}: {
  readonly indices: LoadIndices;
  readonly subject: string | null;
  readonly children: ReactNode;
}) {
  const level =
    indices.kind === "calculable" ? LEVELS[indices.level] : undefined;
  const status = level
    ? `${level.name}, ${level.description}.`
    : "Semáforo no calculable.";
  const announcement = subject ? `${subject}. ${status}` : status;
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md font-semibold text-sm text-text-primary tabular-nums",
        level
          ? `ring-2 ring-inset ${level.tone}`
          : "border border-border-primary border-dashed bg-bg-tertiary"
      )}
    >
      <span aria-hidden="true">{children}</span>
      <span className="sr-only">{announcement}</span>
    </span>
  );
}

function RowToggle({
  open,
  detailId,
  name,
  square,
  onToggle,
}: {
  readonly open: boolean;
  readonly detailId: string;
  readonly name: string;
  readonly square: ReactNode;
  readonly onToggle: () => void;
}) {
  const Caret = open ? CaretUpIcon : CaretDownIcon;
  return (
    <button
      aria-controls={detailId}
      aria-expanded={open}
      className="focus-visible:-outline-offset-2 flex min-h-11 w-full items-center gap-2 px-3 py-1 text-left focus-visible:outline-2 focus-visible:outline-ring"
      onClick={onToggle}
      type="button"
    >
      {square}
      <span
        className="w-32 grow truncate font-medium text-text-primary md:w-44"
        title={name}
      >
        {name}
      </span>
      <Caret aria-hidden className="size-4 shrink-0 text-text-tertiary" />
    </button>
  );
}

function MetricCells({
  columns,
  summary,
  className,
}: {
  readonly columns: readonly MetricColumn[];
  readonly summary: LoadSummary;
  readonly className: string;
}) {
  return columns.map((column) => {
    const value = column.value(summary);
    return (
      <td
        className={cn(
          "whitespace-nowrap px-3 text-right text-text-primary tabular-nums",
          className
        )}
        key={column.key}
      >
        {value === null ? (
          <>
            <span aria-hidden="true" className="text-text-tertiary">
              —
            </span>
            <span className="sr-only">
              {summary.total === null ? "Sin registros" : "No calculable"}
            </span>
          </>
        ) : (
          formatNumber(value, column.digits)
        )}
      </td>
    );
  });
}

function DayFacts({
  day,
  responses,
}: {
  readonly day: LoadDay;
  readonly responses: number | undefined;
}) {
  const rpeLabel = responses === undefined ? "RPE" : "RPE medio";
  return (
    <>
      {responses ? (
        <p>
          {responses} {responses === 1 ? "respuesta" : "respuestas"}
        </p>
      ) : null}
      {day.kind === "recorded" ? (
        <>
          <p>
            {day.minutes} min · {rpeLabel} {formatShort(day.rpe)}
          </p>
          <p className="font-semibold text-sm text-text-primary">
            {formatNumber(day.load, 0)} UA
          </p>
        </>
      ) : null}
      {day.kind === "no-minutes" ? (
        <p>
          {rpeLabel} {formatShort(day.rpe)} · sin minutos
        </p>
      ) : null}
      {day.kind === "missing" ? <p>Sin registro</p> : null}
      {day.kind === "rest" ? <p>Descanso</p> : null}
      {day.kind === "upcoming" ? <p>Pendiente</p> : null}
    </>
  );
}

function LoadDetail({
  name,
  summary,
  days,
  responses,
}: {
  readonly name: string;
  readonly summary: LoadSummary;
  readonly days: readonly DayColumn[];
  readonly responses?: readonly number[];
}) {
  const note = excludedDaysNote(summary.days);
  return (
    <div className="space-y-2 px-3 py-3 text-left">
      <div className="text-sm">
        <p>
          <span className="font-semibold text-text-primary">{name}</span>{" "}
          <span className="text-text-secondary">
            {indicesReason(summary.indices)}
          </span>
        </p>
        {note ? <p className="text-text-tertiary text-xs">{note}</p> : null}
      </div>
      <ul className="flex gap-2 overflow-x-auto md:grid md:grid-cols-7">
        {days.map((day, index) => {
          const load = summary.days[index];
          return (
            <li
              className="w-32 shrink-0 space-y-0.5 rounded-md border border-border-secondary bg-bg-primary p-2 text-text-secondary text-xs tabular-nums md:w-auto"
              key={day.key}
            >
              <p className="font-medium text-text-primary">
                {day.weekday} {day.dateLabel}
              </p>
              {day.matchDay === null ? null : (
                <p className="text-text-tertiary">
                  {day.matchDay.replace("-", "−")}
                </p>
              )}
              {load ? (
                <DayFacts day={load} responses={responses?.[index]} />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ComparisonTable({
  comparison,
  days,
  openPlayerIds,
  teamOpen,
  metricsFolded,
  onTogglePlayer,
  onToggleTeam,
}: {
  readonly comparison: MicrocycleComparison;
  readonly days: readonly DayColumn[];
  readonly openPlayerIds: ReadonlySet<string>;
  readonly teamOpen: boolean;
  readonly metricsFolded: boolean;
  readonly onTogglePlayer: (id: string) => void;
  readonly onToggleTeam: () => void;
}) {
  const { rows, sortProps } = useSortedRows<PlayerComparison, SortKey>(
    comparison.players,
    sortValue
  );
  const columns = metricsFolded ? [TOTAL_COLUMN] : METRIC_COLUMNS;
  const columnCount = columns.length + 1;
  const { team } = comparison;

  return (
    <div
      className={cn(
        "relative min-h-64 flex-1 scroll-pt-11 overflow-auto [container-type:size]",
        teamOpen ? "scroll-pb-[calc(40%+3.5rem)]" : "scroll-pb-14"
      )}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <SortableTableHead
              {...sortProps("name")}
              className="sticky top-0 left-0 z-30 border-border-secondary border-b bg-bg-primary px-3"
            >
              Jugador
            </SortableTableHead>
            {columns.map((column) => (
              <SortableTableHead
                {...sortProps(column.key)}
                className="sticky top-0 z-20 border-border-secondary border-b bg-bg-primary px-3 text-right"
                key={column.key}
                title={column.title}
              >
                {column.label}
              </SortableTableHead>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((player) => {
            const open = openPlayerIds.has(player.id);
            const detailId = `carga-detalle-${player.id}`;
            return [
              <tr key={player.id}>
                <th
                  className="sticky left-0 z-10 border-border-secondary border-b bg-bg-primary p-0 font-normal"
                  scope="row"
                >
                  <RowToggle
                    detailId={detailId}
                    name={player.name}
                    onToggle={() => onTogglePlayer(player.id)}
                    open={open}
                    square={
                      <TrafficLight
                        indices={player.summary.indices}
                        subject={
                          player.shirtNumber === null
                            ? "Sin dorsal"
                            : `Dorsal ${player.shirtNumber}`
                        }
                      >
                        {player.shirtNumber ?? "–"}
                      </TrafficLight>
                    }
                  />
                </th>
                <MetricCells
                  className="border-border-secondary border-b"
                  columns={columns}
                  summary={player.summary}
                />
              </tr>,
              <tr hidden={!open} key={detailId}>
                <td
                  className="border-border-secondary border-b bg-bg-secondary p-0"
                  colSpan={columnCount}
                  id={detailId}
                >
                  {open ? (
                    <div className="sticky left-0 w-[100cqw]">
                      <LoadDetail
                        days={days}
                        name={player.name}
                        summary={player.summary}
                      />
                    </div>
                  ) : null}
                </td>
              </tr>,
            ];
          })}
        </tbody>
        <tfoot className="sticky bottom-0 z-20 bg-bg-tertiary">
          <tr>
            <th
              className="sticky left-0 z-10 border-border-primary border-t bg-bg-tertiary p-0 font-normal"
              scope="row"
            >
              <RowToggle
                detailId="carga-detalle-equipo"
                name={TEAM_NAME}
                onToggle={onToggleTeam}
                open={teamOpen}
                square={
                  <TrafficLight indices={team.summary.indices} subject={null}>
                    <UsersThreeIcon className="size-4" weight="fill" />
                  </TrafficLight>
                }
              />
            </th>
            <MetricCells
              className="border-border-primary border-t bg-bg-tertiary font-semibold"
              columns={columns}
              summary={team.summary}
            />
          </tr>
          <tr hidden={!teamOpen}>
            <td
              className="border-border-secondary border-t bg-bg-tertiary p-0"
              colSpan={columnCount}
              id="carga-detalle-equipo"
            >
              {teamOpen ? (
                <div className="sticky left-0 max-h-[40cqh] w-[100cqw] overflow-y-auto">
                  <LoadDetail
                    days={days}
                    name={TEAM_NAME}
                    responses={team.responses}
                    summary={team.summary}
                  />
                </div>
              ) : null}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
