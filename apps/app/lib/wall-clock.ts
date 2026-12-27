/** The local calendar day of an instant as YYYY-MM-DD. */
export function formatYmd(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * The clock time of an instant where this runs, as YYYY-MM-DDTHH:mm. Sessions
 * are stored as the server's wall clock, so server and browser exchange this
 * form: an ISO instant would shift the hour between their time zones.
 */
export function toWallClock(date: Date): string {
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${formatYmd(date)}T${hours}:${minutes}`;
}
