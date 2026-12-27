export type SessionKind = "MATCH" | "TRAINING" | "RECOVERY" | "OTHER";

export const SHARED_SESSION_MINUTES_DEFAULT = 80;
export const FULL_MATCH_LENGTH_DEFAULT = 95;

/** Minutes that multiply a player's RPE: the player's own minutes, else the team minutes of a non-match session, else check-in duration. */
export function resolveLoadMinutes(input: {
  readonly sessionType: SessionKind | null;
  readonly minutesPlayed: number | null;
  readonly sharedMinutes: number | null;
  readonly checkInDuration: number | null;
}): number | null {
  if (input.sessionType === null) {
    return input.checkInDuration;
  }
  const teamMinutes =
    input.sessionType === "MATCH" ? null : input.sharedMinutes;
  return input.minutesPlayed ?? teamMinutes ?? input.checkInDuration;
}
