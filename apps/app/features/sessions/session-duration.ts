import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "@repo/database/session-minutes";

export const SESSION_MINUTES_MIN = 1;
export const SESSION_MINUTES_MAX = 300;
export const SESSION_MINUTES_ERROR = "Escribe entre 1 y 300 minutos.";

const MINUTE_MS = 60_000;

export type SessionDurationType = "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";

export function defaultDurationMinutes(type: SessionDurationType): number {
  return type === "MATCH"
    ? FULL_MATCH_LENGTH_DEFAULT
    : SHARED_SESSION_MINUTES_DEFAULT;
}

export function fullSessionMinutes(session: {
  readonly type: SessionDurationType;
  readonly sharedMinutes: number | null;
}): number {
  const teamMinutes = session.type === "MATCH" ? null : session.sharedMinutes;
  return teamMinutes ?? defaultDurationMinutes(session.type);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function isSessionMinutes(value: number | null): value is number {
  return (
    value !== null &&
    value >= SESSION_MINUTES_MIN &&
    value <= SESSION_MINUTES_MAX
  );
}

export function stepMinutes(
  current: number,
  delta: number,
  range: { readonly min: number; readonly max: number }
): number {
  return clamp(current + delta, range.min, range.max);
}

/** The team minutes a training record opens on. */
export function openingMinutes(session: {
  readonly sharedMinutes: number | null;
  readonly durationMinutes: number | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
}): number {
  const planned = Math.floor(
    (session.endsAt.getTime() - session.startsAt.getTime()) / MINUTE_MS
  );
  return (
    session.sharedMinutes ??
    // Read only, so minutes typed in the retired duration banner are not lost.
    session.durationMinutes ??
    clamp(planned, SESSION_MINUTES_MIN, SESSION_MINUTES_MAX)
  );
}
