"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import {
  formatTestDelta,
  formatTestValue,
  PHYSICAL_TEST_KINDS,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@repo/design-system/components/chart";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/design-system/components/collapsible";
import Link from "next/link";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { sessionOpenHref } from "@/lib/session-href";
import { formatTestDay } from "./format-test-day";
import type { DatedTestValue, TestResult } from "./test-history";

type TrendProperties = {
  readonly kind: PhysicalTestKind;
  readonly results: readonly TestResult[];
  readonly today: string;
};

const AXIS_STEPS = 4;

/** Ticks on values the test can record, so no two share a label. */
export function trendTicks(
  kind: PhysicalTestKind,
  values: readonly number[]
): number[] {
  const scale = 10 ** PHYSICAL_TESTS[kind].decimals;
  const units = values.map((value) => Math.round(value * scale));
  const low = Math.min(...units);
  const span = Math.max(...units) - low;
  const step = Math.max(1, Math.ceil(span / AXIS_STEPS));
  const start = low - Math.floor((step * AXIS_STEPS - span) / 2);
  return Array.from(
    { length: AXIS_STEPS + 1 },
    (_, index) => (start + index * step) / scale
  );
}

function TrendChart({
  kind,
  results,
  today,
}: TrendProperties): React.JSX.Element {
  const { label, unit } = PHYSICAL_TESTS[kind];
  const data = results.map((result) => ({
    ...result,
    time: Date.parse(`${result.date}T00:00:00.000Z`),
  }));
  const ticks = trendTicks(
    kind,
    results.map((result) => result.value)
  );
  const formatTime = (time: number): string =>
    formatTestDay(new Date(time).toISOString().slice(0, 10), today);

  return (
    <ChartContainer
      className="aspect-auto h-48 w-full"
      config={{ value: { label, color: "var(--chart-1)" } }}
    >
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="time"
          domain={["dataMin", "dataMax"]}
          padding={{ left: 8, right: 8 }}
          scale="time"
          tickFormatter={formatTime}
          tickLine={false}
          type="number"
        />
        <YAxis
          axisLine={false}
          domain={[ticks[0], ticks[AXIS_STEPS]]}
          tickFormatter={(value: number) => formatTestValue(kind, value)}
          tickLine={false}
          ticks={ticks}
          width={44}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value) => (
                <span className="font-medium tabular-nums">
                  {formatTestValue(kind, Number(value))} {unit}
                </span>
              )}
              labelFormatter={(_, payload) =>
                formatTestDay(String(payload[0]?.payload.date), today)
              }
            />
          }
        />
        <Line
          dataKey="value"
          dot={{ r: 4, fill: "var(--color-value)" }}
          stroke="var(--color-value)"
          strokeWidth={2}
          type="linear"
        />
      </LineChart>
    </ChartContainer>
  );
}

export function deltaFrom(
  kind: PhysicalTestKind,
  results: readonly DatedTestValue[],
  index: number
): string | null {
  const before = results[index - 1];
  return before
    ? formatTestDelta(kind, results[index].value - before.value)
    : null;
}

/** `results` ascending by date. */
function TestTrend({
  kind,
  results,
  today,
}: TrendProperties): React.JSX.Element | null {
  const { label, unit } = PHYSICAL_TESTS[kind];
  const latest = results.at(-1);
  if (!latest) {
    return null;
  }
  const delta = deltaFrom(kind, results, results.length - 1);

  return (
    <article className="min-w-0 space-y-3 py-6">
      <header className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-medium text-sm text-text-primary">{label}</h3>
        <p className="font-semibold text-text-primary text-xl tabular-nums">
          {formatTestValue(kind, latest.value)} {unit}
        </p>
        <p className="text-text-secondary text-xs tabular-nums">
          {formatTestDay(latest.date, today)}
          {delta ? ` · ${delta}` : null}
        </p>
      </header>
      {results.length > 1 ? (
        <TrendChart kind={kind} results={results} today={today} />
      ) : null}
      <Collapsible>
        <CollapsibleTrigger className="group flex min-h-11 items-center gap-2 font-medium text-text-secondary text-xs hover:text-text-primary focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-ring">
          Ver resultados
          <CaretDownIcon
            aria-hidden
            className="size-3 transition-transform duration-200 group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="divide-y divide-border-secondary">
            {results
              .map((result, index) => ({
                ...result,
                delta: deltaFrom(kind, results, index),
              }))
              .reverse()
              .map((result) => (
                <li
                  className="flex min-h-11 items-center gap-3 text-sm tabular-nums"
                  key={result.date}
                >
                  <span className="w-28 text-text-secondary">
                    {formatTestDay(result.date, today)}
                  </span>
                  <span className="font-medium text-text-primary">
                    {formatTestValue(kind, result.value)} {unit}
                  </span>
                  <span className="text-text-secondary text-xs">
                    {result.delta}
                  </span>
                  {result.attempts.length > 1 ? (
                    <span className="hidden text-text-secondary text-xs sm:inline">
                      media de {result.attempts.length}
                    </span>
                  ) : null}
                  {result.session ? (
                    <Link
                      aria-label={`Corregir ${label} del ${formatTestDay(result.date, today)}`}
                      className="ml-auto flex min-h-11 items-center text-text-secondary text-xs underline underline-offset-4 hover:text-text-primary"
                      href={sessionOpenHref(result.session.id)}
                    >
                      Corregir
                    </Link>
                  ) : (
                    <span className="ml-auto text-text-secondary text-xs">
                      Sin sesión
                    </span>
                  )}
                </li>
              ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </article>
  );
}

export function TestEvolution({
  results,
  today,
}: {
  readonly results: readonly TestResult[];
  readonly today: string;
}): React.JSX.Element {
  const tested = PHYSICAL_TEST_KINDS.map((kind) => ({
    kind,
    results: results.filter((result) => result.kind === kind),
  })).filter((entry) => entry.results.length > 0);

  return (
    <section className="space-y-2">
      <h2 className="font-medium text-text-secondary text-xs uppercase tracking-wide">
        Evolución
      </h2>
      {tested.length === 0 ? (
        <p className="text-sm text-text-secondary">
          Cuando anotes un test en una sesión, aquí verás su último valor y su
          evolución.
        </p>
      ) : (
        <div className="grid gap-x-8 divide-y divide-border-secondary xl:grid-cols-2 xl:divide-y-0">
          {tested.map((entry) => (
            <TestTrend
              key={entry.kind}
              kind={entry.kind}
              results={entry.results}
              today={today}
            />
          ))}
        </div>
      )}
    </section>
  );
}
