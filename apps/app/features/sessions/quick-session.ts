import {
  defaultDurationMinutes,
  type SessionDurationType,
} from "./session-duration";

export type QuickSessionType = "TRAINING" | "MATCH";

export type SessionDraft = {
  readonly type: SessionDurationType;
  readonly title: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
};

const MINUTE_MS = 60_000;

const QUICK_TITLES: Record<QuickSessionType, string> = {
  TRAINING: "Entrenamiento",
  MATCH: "Partido",
};

/** A new session only needs a type and a start. Title follows the type, and so does the length unless one is planned. */
export function buildQuickSessionDraft(
  type: QuickSessionType,
  startsAt: Date,
  plannedMinutes: number = defaultDurationMinutes(type)
): SessionDraft {
  return {
    type,
    title: QUICK_TITLES[type],
    startsAt,
    endsAt: new Date(startsAt.getTime() + plannedMinutes * MINUTE_MS),
  };
}

/** Dragging keeps the start the caller chose and the session's existing length. */
export function movedSessionWindow(
  source: { readonly startsAt: Date; readonly endsAt: Date },
  startsAt: Date
): { readonly startsAt: Date; readonly endsAt: Date } {
  const durationMs = source.endsAt.getTime() - source.startsAt.getTime();
  return {
    startsAt,
    endsAt: new Date(startsAt.getTime() + durationMs),
  };
}

/** The same clock time on another calendar day. */
export function sameTimeOnDay(startsAt: Date, day: Date): Date {
  const target = new Date(day);
  target.setHours(startsAt.getHours(), startsAt.getMinutes(), 0, 0);
  return target;
}
