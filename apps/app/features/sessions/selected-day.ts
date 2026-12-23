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

/** Null unless the value is a real calendar day written as YYYY-MM-DD. */
export function parseYmd(value: string | null | undefined): Date | null {
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && formatYmd(date) === value
    ? date
    : null;
}

/** The session whose sheet the path shows, if it shows one. */
export function openSessionId(pathname: string): string | null {
  const [, root, id] = pathname.split("/");
  return root === "sessions" && id && id !== "new" ? id : null;
}

/** The calendar day the URL points at. */
export function selectedDay({
  pathname,
  date,
  sessions,
}: {
  readonly pathname: string;
  readonly date: string | null;
  readonly sessions: readonly {
    readonly id: string;
    readonly startsAt: string;
  }[];
}): Date | null {
  if (pathname === "/sessions/new") {
    return parseYmd(date);
  }
  const id = openSessionId(pathname);
  const session = sessions.find((candidate) => candidate.id === id);
  return session ? new Date(session.startsAt) : null;
}
