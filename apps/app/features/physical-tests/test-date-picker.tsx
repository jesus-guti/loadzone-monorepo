"use client";

import { formatCivilDate } from "@repo/design-system/components/date-picker";
import { DatePicker } from "@/components/date-picker";
import { formatTestDay } from "./format-test-day";

export function TestDatePicker({
  date,
  today,
  onChange,
}: {
  readonly date: string;
  readonly today: string;
  readonly onChange: (date: string) => void;
}): React.JSX.Element {
  return (
    <DatePicker
      className="w-auto shrink-0"
      formatDisplay={(selected) => {
        const civil = formatCivilDate(selected);
        return civil === today ? "Hoy" : formatTestDay(civil, today);
      }}
      max={today}
      onChange={onChange}
      triggerClassName="h-11 min-w-32"
      value={date}
    />
  );
}
