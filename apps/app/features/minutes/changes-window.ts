import type { SubstitutionInput } from "./derive";

export type ChangeWindow =
  | { readonly status: "open" }
  | { readonly status: "closed"; readonly message: string };

const TEAM_TIME_ZONE = "Europe/Madrid";

function formatKickoff(startsAt: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(startsAt);
}

function kickoffLabel(startsAt: Date, timeZone: string): string {
  const zone = timeZone.trim() || TEAM_TIME_ZONE;
  try {
    return formatKickoff(startsAt, zone);
  } catch {
    return formatKickoff(startsAt, TEAM_TIME_ZONE);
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
    message: `Los cambios se pueden anotar desde las ${kickoffLabel(input.startsAt, input.timeZone)}`,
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
