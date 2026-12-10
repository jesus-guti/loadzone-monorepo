export type SessionKind = "MATCH" | "TRAINING" | "RECOVERY" | "OTHER";

export const SHARED_SESSION_MINUTES_DEFAULT = 80;
export const FULL_MATCH_LENGTH_DEFAULT = 95;

const DUPLICATE_MINUTE_DEFAULT =
  /(?:MINUTES|MATCH_LENGTH)[A-Z0-9_]*\s*=\s*(?:80|95)\b/;

export const DUPLICATE_MINUTE_DEFAULT_ERROR =
  "Use SHARED_SESSION_MINUTES_DEFAULT or FULL_MATCH_LENGTH_DEFAULT from @repo/database/session-minutes. Do not declare another 80 or 95 minute default.";

export function duplicateMinuteDefaultLines(source: string): readonly number[] {
  return source
    .split("\n")
    .flatMap((line, index) =>
      DUPLICATE_MINUTE_DEFAULT.test(line) ? [index + 1] : []
    );
}

/** Minutes that multiply a player's RPE. Match minutes win, then shared session minutes, then check-in duration. */
export function resolveLoadMinutes(input: {
  readonly sessionType: SessionKind | null;
  readonly minutesPlayed: number | null;
  readonly sharedMinutes: number | null;
  readonly checkInDuration: number | null;
}): number | null {
  if (input.sessionType === "MATCH" && input.minutesPlayed !== null) {
    return input.minutesPlayed;
  }
  if (
    input.sessionType !== null &&
    input.sessionType !== "MATCH" &&
    input.sharedMinutes !== null
  ) {
    return input.sharedMinutes;
  }
  return input.checkInDuration;
}
