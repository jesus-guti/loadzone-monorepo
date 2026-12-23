"use client";

import {
  PHYSICAL_TEST_KINDS,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { PlayerFace } from "@/features/dashboard/player-switcher";
import { PreviousResult } from "./previous-result";
import type { SquadTestRow, UpcomingSession } from "./queries";
import { ScheduleTest } from "./schedule-test";
import { TestDatePicker } from "./test-date-picker";
import {
  TEST_FIELD_LIST,
  TestResultField,
  testRowClass,
} from "./test-result-field";
import { testsHref } from "./url";
import { useSavedAttempts } from "./use-saved-attempts";

type SquadTestSheetProperties = {
  readonly kind: PhysicalTestKind;
  readonly date: string;
  readonly today: string;
  readonly rows: readonly SquadTestRow[];
  readonly upcomingSessions: readonly UpcomingSession[];
};

/** Deep links can land on a pill that is scrolled out of a phone's width. */
function revealPill(pill: HTMLAnchorElement | null): void {
  pill?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

export function SquadTestSheet({
  kind,
  date,
  today,
  rows,
  upcomingSessions,
}: SquadTestSheetProperties): React.JSX.Element {
  const router = useRouter();
  const { hint, maxAttempts } = PHYSICAL_TESTS[kind];
  // Today stays implicit so a bookmarked test keeps opening on the current day.
  const linkedDate = date === today ? undefined : date;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 pt-0 pb-24 md:pb-4">
      <nav aria-label="Tests" className="flex gap-2 overflow-x-auto p-1">
        {PHYSICAL_TEST_KINDS.map((option) => (
          <Link
            {...(option === kind && {
              "aria-current": "page" as const,
              ref: revealPill,
            })}
            className={cn(
              "flex h-11 shrink-0 items-center rounded-full border px-4 font-medium text-sm focus-visible:outline-2 focus-visible:outline-ring",
              option === kind
                ? "border-transparent bg-text-primary text-bg-primary"
                : "border-border-secondary text-text-secondary hover:text-text-primary"
            )}
            href={testsHref(option, linkedDate)}
            key={option}
          >
            {PHYSICAL_TESTS[option].label}
          </Link>
        ))}
      </nav>

      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-text-secondary">
          {hint}
          {maxAttempts > 1
            ? ` Anota hasta ${maxAttempts} intentos y se guarda la media. Con uno basta.`
            : null}
        </p>
        <ScheduleTest kind={kind} sessions={upcomingSessions} today={today} />
      </div>

      <SquadList
        date={date}
        datePicker={
          <TestDatePicker
            date={date}
            onChange={(next) => router.replace(testsHref(kind, next))}
            today={today}
          />
        }
        key={`${kind}:${date}`}
        kind={kind}
        rows={rows}
      />
    </div>
  );
}

function SquadList({
  kind,
  date,
  rows,
  datePicker,
}: Pick<SquadTestSheetProperties, "kind" | "date" | "rows"> & {
  readonly datePicker: ReactNode;
}): React.JSX.Element {
  const [savedAttemptsOf, markSaved] = useSavedAttempts(
    new Map(rows.map((row) => [row.playerId, row.attempts]))
  );

  if (rows.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-text-secondary">
        Todavía no hay jugadores en este equipo.{" "}
        <Link
          className="font-medium text-text-primary underline underline-offset-4"
          href="/players/new"
        >
          Añadir jugador
        </Link>
      </p>
    );
  }

  const filled = rows.filter(
    (row) => savedAttemptsOf(row.playerId).length > 0
  ).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        {datePicker}
        <p className="text-text-secondary text-xs tabular-nums">
          {filled} de {rows.length} anotados
        </p>
      </div>
      <ul
        className="divide-y divide-border-secondary border-border-secondary border-y"
        {...TEST_FIELD_LIST}
      >
        {rows.map((row) => (
          <li className={testRowClass(kind)} key={row.playerId}>
            <Link
              className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
              href={`/players/${row.playerId}?tab=tests`}
            >
              <PlayerFace
                player={{
                  id: row.playerId,
                  name: row.name,
                  imageUrl: row.imageUrl,
                }}
                size="md"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium text-sm text-text-primary">
                  {row.name}
                </span>
                <PreviousResult
                  date={date}
                  kind={kind}
                  previous={row.previous}
                />
              </span>
            </Link>
            <TestResultField
              date={date}
              kind={kind}
              onSaved={(attempts) => markSaved(row.playerId, attempts)}
              playerId={row.playerId}
              playerName={row.name}
              previousValue={row.previous?.value ?? null}
              savedAttempts={savedAttemptsOf(row.playerId)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
