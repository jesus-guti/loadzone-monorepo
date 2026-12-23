"use client";

import {
  PHYSICAL_TEST_KINDS,
  PHYSICAL_TESTS,
} from "@repo/database/physical-tests";
import { useState } from "react";
import { PreviousResult } from "./previous-result";
import type { PlayerTestResult } from "./queries";
import { TestDatePicker } from "./test-date-picker";
import { TestEvolution } from "./test-evolution";
import { TEST_FIELD_LIST, TestResultField } from "./test-result-field";
import { useSavedValues } from "./use-saved-values";

/** `results` ascending by date. */
export function PlayerTestsPanel({
  playerId,
  playerName,
  results,
  today,
}: {
  readonly playerId: string;
  readonly playerName: string;
  readonly results: readonly PlayerTestResult[];
  readonly today: string;
}): React.JSX.Element {
  const [date, setDate] = useState(today);
  const [valueOf, markSaved] = useSavedValues(
    new Map(
      results.map((result) => [`${result.kind}:${result.date}`, result.value])
    )
  );

  return (
    <div className="space-y-10">
      <section className="max-w-3xl space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium text-text-secondary text-xs uppercase tracking-wide">
            Registrar
          </h2>
          <TestDatePicker date={date} onChange={setDate} today={today} />
        </div>
        <ul
          className="divide-y divide-border-secondary border-border-secondary border-y"
          {...TEST_FIELD_LIST}
        >
          {PHYSICAL_TEST_KINDS.map((kind) => {
            const key = `${kind}:${date}`;
            const previous =
              results
                .filter((result) => result.kind === kind && result.date < date)
                .at(-1) ?? null;
            return (
              <li
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3"
                key={`${playerId}:${key}`}
              >
                <div className="min-w-0">
                  <span className="block truncate font-medium text-sm text-text-primary">
                    {PHYSICAL_TESTS[kind].label}
                  </span>
                  <PreviousResult
                    date={date}
                    kind={kind}
                    previous={previous}
                  />
                </div>
                <TestResultField
                  date={date}
                  kind={kind}
                  onSaved={(value) => markSaved(key, value)}
                  playerId={playerId}
                  playerName={playerName}
                  previousValue={previous?.value ?? null}
                  savedValue={valueOf(key)}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <TestEvolution results={results} today={today} />
    </div>
  );
}
