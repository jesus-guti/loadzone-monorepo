const dayFormat = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const dayWithYearFormat = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "16 dic", with the year only when it differs from the reference day's. */
export function formatTestDay(date: string, referenceDate: string): string {
  const format =
    date.slice(0, 4) === referenceDate.slice(0, 4)
      ? dayFormat
      : dayWithYearFormat;
  return format.format(new Date(`${date}T00:00:00.000Z`));
}
