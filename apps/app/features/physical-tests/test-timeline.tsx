"use client";

import {
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import Link from "next/link";
import { sessionOpenHref } from "@/lib/session-href";
import { formatTestDay } from "./format-test-day";
import { showNewest } from "./show-newest";
import type { TestOccasion } from "./test-history";

export function TestTimeline({
  kinds,
  occasions,
  today,
}: {
  readonly kinds: readonly PhysicalTestKind[];
  readonly occasions: readonly TestOccasion[];
  readonly today: string;
}): React.JSX.Element {
  return (
    <section className="space-y-2">
      <h2 className="font-medium text-text-secondary text-xs uppercase tracking-wide">
        Línea temporal
      </h2>
      <div className="relative overflow-x-auto">
        <table className="border-separate border-spacing-0" ref={showNewest}>
          <thead>
            <tr>
              <th
                className="sticky left-0 z-10 bg-bg-primary text-left"
                scope="col"
              >
                <span className="sr-only">Test</span>
              </th>
              {occasions.map((occasion) => (
                <th
                  className="min-w-28 px-2 align-bottom font-normal"
                  key={`${occasion.date}:${occasion.session?.id ?? ""}`}
                  scope="col"
                >
                  <span className="block font-medium text-text-primary text-xs tabular-nums">
                    {formatTestDay(occasion.date, today)}
                  </span>
                  {occasion.session ? (
                    <Link
                      className="mx-auto flex min-h-11 max-w-28 items-center justify-center text-text-secondary text-xs hover:text-text-primary"
                      href={sessionOpenHref(occasion.session.id)}
                    >
                      <span className="truncate underline underline-offset-2">
                        {occasion.session.title}
                      </span>
                    </Link>
                  ) : (
                    <span className="flex min-h-11 items-center justify-center text-text-secondary text-xs">
                      Sin sesión
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kinds.map((kind) => (
              <tr key={kind}>
                <th
                  className="sticky left-0 z-10 whitespace-nowrap bg-bg-primary pr-3 text-left font-medium text-sm text-text-primary"
                  scope="row"
                >
                  {PHYSICAL_TESTS[kind].label}
                </th>
                {occasions.map((occasion) => {
                  const test = occasion.tests.find(
                    (entry) => entry.kind === kind
                  );
                  return (
                    <td
                      className="relative h-10 px-2 text-center"
                      key={`${occasion.date}:${occasion.session?.id ?? ""}`}
                    >
                      <span
                        aria-hidden
                        className="absolute inset-x-0 top-1/2 h-px bg-border-secondary"
                      />
                      {test ? (
                        <span className="relative inline-flex items-center gap-1.5 bg-bg-primary px-1">
                          <span
                            aria-hidden
                            className="size-2.5 rounded-full bg-chart-1"
                          />
                          <span
                            aria-hidden
                            className="text-text-primary text-xs tabular-nums"
                          >
                            {test.players}
                          </span>
                          <span className="sr-only">
                            {test.players}{" "}
                            {test.players === 1 ? "jugador" : "jugadores"}
                          </span>
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
