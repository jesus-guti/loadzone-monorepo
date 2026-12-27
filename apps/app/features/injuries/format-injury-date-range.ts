const MONTHS_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

function formatDateEs(isoDate: string): string {
  const [yearRaw, monthRaw, dayRaw] = isoDate.split("-");
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  const day = Number(dayRaw);
  if (
    !(
      Number.isFinite(year) &&
      Number.isFinite(month) &&
      Number.isFinite(day)
    ) ||
    month < 1 ||
    month > 12
  ) {
    return isoDate;
  }
  return `${day} ${MONTHS_ES[month - 1]} ${year}`;
}

/** Closed: «Desde … hasta …»; open: «Desde … · Abierta». */
export function formatInjuryDateRangeEs(
  startDate: string,
  endDate: string | null
): string {
  if (endDate === null) {
    return `Desde ${formatDateEs(startDate)} · Abierta`;
  }
  return `Desde ${formatDateEs(startDate)} hasta ${formatDateEs(endDate)}`;
}
