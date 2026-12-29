"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import { formatTestValue, PHYSICAL_TESTS } from "@repo/database/physical-tests";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/design-system/components/collapsible";
import Link from "next/link";
import { useState } from "react";
import { PlayerFace } from "@/features/dashboard/player-switcher";
import { formatTestDay } from "./format-test-day";
import type { SessionTestSheet } from "./queries";
import {
  TEST_FIELD_LIST,
  TestResultField,
  testRowClass,
} from "./test-result-field";
import { useSavedAttempts } from "./use-saved-attempts";

type TestSheetProperties = SessionTestSheet & {
  readonly sessionId: string;
  readonly date: string;
  readonly startsOpen: boolean;
};

export function TestSheet({
  sessionId,
  date,
  kind,
  rows,
  startsOpen,
}: TestSheetProperties): React.JSX.Element {
  const { label, unit, hint, maxAttempts } = PHYSICAL_TESTS[kind];
  const [open, setOpen] = useState(startsOpen);
  const [savedAttemptsOf, markSaved] = useSavedAttempts(
    new Map(rows.map((row) => [row.playerId, row.attempts]))
  );
  const filled = rows.filter(
    (row) => savedAttemptsOf(row.playerId).length > 0
  ).length;

  return (
    <Collapsible
      className="border-border-secondary border-t"
      onOpenChange={setOpen}
      open={open}
    >
      <h4>
        <CollapsibleTrigger className="group flex min-h-11 w-full items-center gap-2 text-left focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-ring">
          <span className="font-medium text-sm text-text-primary">{label}</span>
          <span className="ml-auto text-text-secondary text-xs tabular-nums">
            {filled} de {rows.length} anotados
          </span>
          <CaretDownIcon
            aria-hidden
            className="size-3 transition-transform duration-200 group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
      </h4>
      <CollapsibleContent keepMounted>
        <p className="pb-2 text-sm text-text-secondary">
          {hint}
          {maxAttempts > 1
            ? ` Anota hasta ${maxAttempts} intentos y se guarda la media. Con uno basta.`
            : null}
        </p>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-secondary">
            Todavía no hay jugadores en este equipo.{" "}
            <Link
              className="font-medium text-text-primary underline underline-offset-4"
              href="/players/new"
            >
              Añadir jugador
            </Link>
          </p>
        ) : (
          <ul
            className="divide-y divide-border-secondary border-border-secondary border-t"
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
                    <span className="block text-text-secondary text-xs tabular-nums">
                      {row.previous
                        ? `Antes: ${formatTestValue(kind, row.previous.value)} ${unit} · ${formatTestDay(row.previous.date, date)}`
                        : "Sin registros"}
                    </span>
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
                  sessionId={sessionId}
                />
              </li>
            ))}
          </ul>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
