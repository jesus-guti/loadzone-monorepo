import type { SubstitutionInput } from "./derive";

export type ChangeWindow =
  | { readonly status: "open" }
  | { readonly status: "closed"; readonly message: string };

const TEAM_TIME_ZONE = "Europe/Madrid";

const TIME_OF_DAY: Intl.DateTimeFormatOptions = {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
};

function formatKickoff(
  startsAt: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions
): string {
  return new Intl.DateTimeFormat("es-ES", { ...options, timeZone }).format(
    startsAt
  );
}

export function kickoffLabel(
  startsAt: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions
): string {
  const zone = timeZone.trim() || TEAM_TIME_ZONE;
  try {
    return formatKickoff(startsAt, zone, options);
  } catch {
    return formatKickoff(startsAt, TEAM_TIME_ZONE, options);
  }
}

function zoneOffsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((entry) => entry.type === type)?.value);
  const wall = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second")
  );
  return wall - (instant - (instant % 1000));
}

function wallClockIn(wall: number, timeZone: string): Date {
  const first = wall - zoneOffsetMs(wall, timeZone);
  return new Date(wall - zoneOffsetMs(first, timeZone));
}

/**
 * Sessions are typed and shown as the server's own wall clock (UTC on
 * Vercel), so the kickoff the staff see is that wall clock in team time.
 */
export function kickoffInstant(startsAt: Date, timeZone: string): Date {
  const wall = Date.UTC(
    startsAt.getFullYear(),
    startsAt.getMonth(),
    startsAt.getDate(),
    startsAt.getHours(),
    startsAt.getMinutes()
  );
  const zone = timeZone.trim() || TEAM_TIME_ZONE;
  try {
    return wallClockIn(wall, zone);
  } catch {
    return wallClockIn(wall, TEAM_TIME_ZONE);
  }
}

export function changesAreOpen(window: ChangeWindow): boolean {
  switch (window.status) {
    case "open":
      return true;
    case "closed":
      return false;
    default: {
      const unreachable: never = window;
      return unreachable;
    }
  }
}

export function closedChangeMessage(window: ChangeWindow): string | null {
  switch (window.status) {
    case "open":
      return null;
    case "closed":
      return window.message;
    default: {
      const unreachable: never = window;
      return unreachable;
    }
  }
}

export function changeWindow(input: {
  readonly startsAt: Date;
  readonly timeZone: string;
  readonly now: Date;
}): ChangeWindow {
  if (input.now.getTime() >= input.startsAt.getTime()) {
    return { status: "open" };
  }
  return {
    status: "closed",
    message: `Los cambios se pueden anotar desde las ${kickoffLabel(input.startsAt, input.timeZone, TIME_OF_DAY)}`,
  };
}

function stamp(change: SubstitutionInput): string {
  return `${change.minute}\u0000${change.playerOutId}\u0000${change.playerInId ?? ""}`;
}

export function substitutionsUnchanged(
  saved: readonly SubstitutionInput[],
  next: readonly SubstitutionInput[]
): boolean {
  if (saved.length !== next.length) {
    return false;
  }
  const left = saved.map(stamp).sort();
  const right = next.map(stamp).sort();
  return left.every((value, index) => value === right[index]);
}
