"use client";

import {
  PHYSICAL_TEST_KINDS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { toast } from "@repo/design-system/components/sonner";
import { useOptimistic, useTransition } from "react";
import { setSessionTest } from "./actions";
import type { SessionTestSheet } from "./queries";
import { TestSheet } from "./session-test-sheet";
import { TestChip } from "./test-chip";

export type SessionTests = {
  readonly kinds: readonly PhysicalTestKind[];
  readonly sheets: readonly SessionTestSheet[] | null;
  readonly date: string;
};

function PlannedTestChip({
  sessionId,
  kind,
  planned,
}: {
  readonly sessionId: string;
  readonly kind: PhysicalTestKind;
  readonly planned: boolean;
}): React.JSX.Element {
  const [shown, setShown] = useOptimistic(planned);
  const [, startTransition] = useTransition();

  const toggle = (): void => {
    const next = !shown;
    startTransition(async () => {
      setShown(next);
      try {
        const result = await setSessionTest({ sessionId, kind, planned: next });
        if (!result.success) {
          toast.error(result.error);
        }
      } catch (cause) {
        console.error("Could not set the session test", cause);
        toast.error("No se pudo guardar. Revisa la conexión.");
      }
    });
  };

  return <TestChip kind={kind} onClick={toggle} selected={shown} />;
}

function sectionHint({ kinds, sheets }: SessionTests): string {
  if (kinds.length === 0) {
    return "Marca los tests que se hacen en esta sesión.";
  }
  return sheets === null
    ? "Podrás anotar los resultados el día de la sesión."
    : "Los resultados se guardan al escribirlos.";
}

export function SessionTestsSection({
  sessionId,
  tests,
}: {
  readonly sessionId: string;
  readonly tests: SessionTests;
}): React.JSX.Element {
  const { kinds, sheets, date } = tests;

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">{sectionHint(tests)}</p>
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
      {sheets === null || sheets.length === 0 ? null : (
        <div>
          {sheets.map((sheet, index) => (
            <TestSheet
              {...sheet}
              date={date}
              key={`${sheet.kind}:${date}`}
              sessionId={sessionId}
              startsOpen={index === 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}
