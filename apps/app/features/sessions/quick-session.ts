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

function withDefaultEnd(
  type: SessionDurationType,
  title: string,
  startsAt: Date
): SessionDraft {
  return {
    type,
    title,
    startsAt,
    endsAt: new Date(
      startsAt.getTime() + defaultDurationMinutes(type) * MINUTE_MS
    ),
  };
}

/** A new session only needs a type and a start. Title and length follow the type. */
export function buildQuickSessionDraft(
  type: QuickSessionType,
  startsAt: Date
): SessionDraft {
  return withDefaultEnd(type, QUICK_TITLES[type], startsAt);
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
