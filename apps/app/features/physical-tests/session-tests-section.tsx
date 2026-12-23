"use client";

import {
  PHYSICAL_TEST_KINDS,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import Link from "next/link";
import { TestChip } from "./test-chip";
import { testsHref } from "./url";
import { usePlannedTest } from "./use-planned-test";

export type SessionTests = {
  readonly kinds: readonly PhysicalTestKind[];
  /** Civil day of the Session. */
  readonly date: string;
  readonly today: string;
};

function PlannedTestChip(properties: {
  readonly sessionId: string;
  readonly kind: PhysicalTestKind;
  readonly planned: boolean;
}): React.JSX.Element {
  const [planned, toggle] = usePlannedTest(properties);
  return (
    <TestChip kind={properties.kind} onClick={toggle} selected={planned} />
  );
}

export function SessionTestsSection({
  sessionId,
  tests: { kinds, date, today },
}: {
  readonly sessionId: string;
  readonly tests: SessionTests;
}): React.JSX.Element {
  const recordable =
    date <= today
      ? PHYSICAL_TEST_KINDS.filter((kind) => kinds.includes(kind))
      : [];

  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-medium text-sm text-text-primary">Tests</h2>
        <p className="text-text-tertiary text-xs">Se guardan al marcarlos</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {PHYSICAL_TEST_KINDS.map((kind) => (
          <PlannedTestChip
            key={kind}
            kind={kind}
            planned={kinds.includes(kind)}
            sessionId={sessionId}
          />
        ))}
      </div>
      {recordable.length > 0 ? (
        <div className="flex flex-wrap gap-x-4 print:hidden">
          {recordable.map((kind) => (
            <Link
              className="flex min-h-9 items-center text-brand text-sm underline underline-offset-4"
              href={testsHref(kind, date)}
              key={kind}
            >
              Anotar {PHYSICAL_TESTS[kind].label}
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
