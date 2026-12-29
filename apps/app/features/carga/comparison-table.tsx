"use client";

import { CaretDownIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";
import { SortableTableHead, useSortedRows } from "@/components/sortable-table";
import type {
  LoadDay,
  LoadIndices,
  LoadLevel,
  LoadSummary,
  MicrocycleComparison,
  PlayerComparison,
} from "./comparison";
import styles from "./comparison.module.css";
import type { DayColumn } from "./microcycles";

const TEAM_NAME = "Media del equipo";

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
      title={level?.title ?? "No calculable"}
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
  return (
    <button
      aria-controls={detailId}
      aria-expanded={open}
      className={cn(
        "focus-visible:-outline-offset-2 flex min-h-11 w-full items-center gap-1.5 px-3 py-1 text-left focus-visible:outline-2 focus-visible:outline-ring",
        styles.rowToggle
      )}
      onClick={onToggle}
      type="button"
    >
      <CaretDownIcon
        aria-hidden
        className={cn("size-3 shrink-0 text-text-secondary", styles.caret)}
        weight="bold"
      />
      {square}
      <span
        className="w-32 grow truncate font-medium text-text-primary md:w-44"
        title={name}
      >
        {name}
      </span>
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
        <span className={styles.appear}>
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
        </span>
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
  id,
  open,
  columnCount,
  summary,
  days,
  responses,
}: {
  readonly id: string;
  readonly open: boolean;
  readonly columnCount: number;
  readonly summary: LoadSummary;
  readonly days: readonly DayColumn[];
  readonly responses?: readonly number[];
}) {
  const isTeam = responses !== undefined;
  return (
    <tr aria-hidden={!open}>
      <td
        className={cn("p-0", isTeam ? "bg-bg-tertiary" : "bg-bg-secondary")}
        colSpan={columnCount}
        id={id}
      >
        <div
          className={cn("sticky left-0 w-[100cqw]", styles.detail)}
          data-open={open}
          inert={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <ul
              className={cn(
                "flex gap-2 overflow-x-auto px-3 py-3 md:grid md:grid-cols-7",
                isTeam
                  ? "max-h-[40cqh] overflow-y-auto border-border-secondary border-t"
                  : "border-border-secondary border-b"
              )}
            >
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
        </div>
      </td>
    </tr>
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
      <table
        className={cn(
          "w-full border-separate border-spacing-0 text-sm",
          styles.table
        )}
      >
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
                <span className={styles.appear}>{column.label}</span>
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
              <LoadDetail
                columnCount={columnCount}
                days={days}
                id={detailId}
                key={detailId}
                open={open}
                summary={player.summary}
              />,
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
                    <span className={styles.icon}>
                      <UsersThreeIcon className="size-4" />
                      <UsersThreeIcon className="size-4" weight="fill" />
                    </span>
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
          <LoadDetail
            columnCount={columnCount}
            days={days}
            id="carga-detalle-equipo"
            open={teamOpen}
            responses={team.responses}
            summary={team.summary}
          />
        </tfoot>
      </table>
    </div>
  );
}
