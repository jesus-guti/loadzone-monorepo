/** The local calendar day of an instant as YYYY-MM-DD. */
export function formatYmd(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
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
