"use client";

import {
  formatTestDelta,
  formatTestValue,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import Link from "next/link";
import { PlayerFace } from "@/features/dashboard/player-switcher";
import { formatTestDay } from "./format-test-day";
import { showNewest } from "./show-newest";
import { deltaFrom } from "./test-evolution";
import type { buildSquadEvolution, TestResult } from "./test-history";
import { testsHref } from "./url";

const TREND_WIDTH = 96;
const TREND_HEIGHT = 32;
const TREND_INSET = 4;

function civilTime(date: string): number {
  return Date.parse(`${date}T00:00:00.000Z`);
}

function TrendLine({
  results,
  dates,
}: {
  readonly results: readonly TestResult[];
  readonly dates: readonly string[];
}): React.JSX.Element | null {
  if (results.length < 2) {
    return null;
  }
  const [from] = dates;
  const to = dates.at(-1) ?? from;
  const values = results.map((result) => result.value);
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const duration = civilTime(to) - civilTime(from);
  const points = results.map((result) => ({
    date: result.date,
    x:
      TREND_INSET +
      ((civilTime(result.date) - civilTime(from)) / duration) *
        (TREND_WIDTH - 2 * TREND_INSET),
    y:
      range === 0
        ? TREND_HEIGHT / 2
        : TREND_HEIGHT -
          TREND_INSET -
          ((result.value - low) / range) * (TREND_HEIGHT - 2 * TREND_INSET),
  }));

  return (
    <svg
      aria-hidden="true"
      className="overflow-visible"
      height={TREND_HEIGHT}
      width={TREND_WIDTH}
    >
      <polyline
        fill="none"
        points={points.map((point) => `${point.x},${point.y}`).join(" ")}
        stroke="var(--chart-1)"
        strokeLinejoin="round"
        strokeWidth={2}
      />
      {points.map((point) => (
        <circle
          cx={point.x}
          cy={point.y}
          fill="var(--chart-1)"
          key={point.date}
          r={3}
        />
      ))}
    </svg>
  );
}

export function SquadTestEvolution({
  kind,
  evolution: { dates, rows },
  today,
}: {
  readonly kind: PhysicalTestKind;
  readonly evolution: ReturnType<typeof buildSquadEvolution>;
  readonly today: string;
}): React.JSX.Element {
  const { label, unit } = PHYSICAL_TESTS[kind];

  return (
    <section className="space-y-2">
      <h2 className="font-medium text-sm text-text-primary">
        {label} ({unit})
      </h2>
      {rows.length === 0 ? (
        <p className="text-sm text-text-secondary">
          Todavía no hay resultados de este test.
        </p>
      ) : (
        <Table ref={showNewest}>
          <TableHeader>
            <TableRow>
              <TableHead
                className="sticky left-0 z-10 bg-bg-primary"
                scope="col"
              >
                Jugador
              </TableHead>
              {dates.map((date) => (
                <TableHead className="text-right" key={date} scope="col">
                  {formatTestDay(date, today)}
                </TableHead>
              ))}
              <TableHead scope="col">Evolución</TableHead>
              <TableHead className="text-right" scope="col">
                Cambio
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ player, results }) => {
              const first = results[0];
              const latest = results.at(-1) ?? first;
              return (
                <TableRow className="hover:bg-transparent" key={player.id}>
                  <TableHead
                    className="sticky left-0 z-10 bg-bg-primary text-sm! text-text-primary normal-case"
                    scope="row"
                  >
                    <Link
                      className="flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
                      href={testsHref({ by: "player", playerId: player.id })}
                    >
                      <PlayerFace player={player} size="sm" />
                      <span className="max-w-28 truncate sm:max-w-56">
                        {player.name}
                      </span>
                    </Link>
                  </TableHead>
                  {dates.map((date) => {
                    const index = results.findIndex(
                      (result) => result.date === date
                    );
                    return (
                      <TableCell
                        className="text-right text-text-primary tabular-nums"
                        key={date}
                      >
                        {index === -1 ? (
                          <span className="text-text-secondary">—</span>
                        ) : (
                          <>
                            <span className="block">
                              {formatTestValue(kind, results[index].value)}
                            </span>
                            <span className="block text-text-secondary text-xs">
                              {deltaFrom(kind, results, index)}
                            </span>
                          </>
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell>
                    <TrendLine dates={dates} results={results} />
                  </TableCell>
                  <TableCell className="text-right text-text-primary tabular-nums">
                    {results.length > 1
                      ? formatTestDelta(kind, latest.value - first.value)
                      : "—"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
