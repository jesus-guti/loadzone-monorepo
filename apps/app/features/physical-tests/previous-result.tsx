import {
  formatTestValue,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { formatTestDay } from "./format-test-day";
import type { DatedTestValue } from "./queries";

export function PreviousResult({
  kind,
  previous,
  date,
}: {
  readonly kind: PhysicalTestKind;
  readonly previous: DatedTestValue | null;
  readonly date: string;
}): React.JSX.Element {
  return (
    <span className="block text-text-secondary text-xs tabular-nums">
      {previous
        ? `Anterior: ${formatTestValue(kind, previous.value)} ${PHYSICAL_TESTS[kind].unit} · ${formatTestDay(previous.date, date)}`
        : "Sin registros"}
    </span>
  );
}
