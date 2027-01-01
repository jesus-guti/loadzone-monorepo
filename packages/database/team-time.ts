type LocalDateTime = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
};

export function readLocalParts(date: Date, timeZone: string): LocalDateTime {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((part) => part.type === type)?.value;
    return value ? Number(value) : Number.NaN;
  };
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

export function utcInstantForLocalDateTime(
  timeZone: string,
  { year, month, day, hour, minute }: LocalDateTime
): Date {
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let i = 0; i < 4; i += 1) {
    const local = readLocalParts(new Date(guess), timeZone);
    guess +=
      target -
      Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute
      );
  }
  return new Date(guess);
}

export function toWallClock(instant: Date, timeZone: string): string {
  const { year, month, day, hour, minute } = readLocalParts(instant, timeZone);
  return new Date(Date.UTC(year, month - 1, day, hour, minute))
    .toISOString()
    .slice(0, 16);
}

export function fromWallClock(wallClock: string, timeZone: string): Date {
  const civil = new Date(`${wallClock}Z`);
  return utcInstantForLocalDateTime(timeZone, {
    year: civil.getUTCFullYear(),
    month: civil.getUTCMonth() + 1,
    day: civil.getUTCDate(),
    hour: civil.getUTCHours(),
    minute: civil.getUTCMinutes(),
  });
}

export function clockTime(wallClock: string): string {
  return wallClock.slice(11);
}

const DEFAULT_TEAM_TIME_ZONE = "Europe/Madrid";
const MAX_TIME_ZONE_LENGTH = 100;

export function resolveTeamTimeZone(
  timezone: string | null | undefined
): string {
  const value = timezone?.trim() ?? "";
  if (value.length === 0 || value.length > MAX_TIME_ZONE_LENGTH) {
    return DEFAULT_TEAM_TIME_ZONE;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return DEFAULT_TEAM_TIME_ZONE;
  }
}
