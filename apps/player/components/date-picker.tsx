"use client";

import {
  type DatePickerProps,
  DatePicker as DesignSystemDatePicker,
} from "@repo/design-system/components/date-picker";

export type { DatePickerProps } from "@repo/design-system/components/date-picker";

/** Player-app date picker with Spanish calendar + display defaults. */
export function DatePicker({
  placeholder = "Seleccionar fecha",
  displayLocale = "es-ES",
  calendarLocale = "es",
  ...props
}: DatePickerProps) {
  return (
    <DesignSystemDatePicker
      calendarLocale={calendarLocale}
      displayLocale={displayLocale}
      placeholder={placeholder}
      {...props}
    />
  );
}
