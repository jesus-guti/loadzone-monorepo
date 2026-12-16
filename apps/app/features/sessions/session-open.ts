export type CreatedSessionType = "TRAINING" | "MATCH";

/** The session page. For a match, that page is the lineup. */
export function sessionOpenHref(sessionId: string): string {
  return `/sessions/${sessionId}`;
}

export type CalendarSessionTarget = {
  readonly id: string;
  readonly type: "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";
  readonly status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  readonly startsAt: Date;
  readonly sharedMinutes: number | null;
};

/**
 * A started training still missing its minutes opens straight on the
 * minutes question. Everything else opens the session page.
 */
export function calendarSessionHref(
  session: CalendarSessionTarget,
  now: Date
): string {
  const minutesPending =
    session.type === "TRAINING" &&
    session.status !== "CANCELLED" &&
    session.sharedMinutes === null &&
    session.startsAt.getTime() <= now.getTime();
  return minutesPending
    ? `${sessionOpenHref(session.id)}/minutos`
    : sessionOpenHref(session.id);
}

/**
 * After create, a match opens its lineup. A training returns to the calendar.
 */
export function createdSessionHref(
  type: CreatedSessionType,
  sessionId: string
): string {
  switch (type) {
    case "MATCH":
      return sessionOpenHref(sessionId);
    case "TRAINING":
      return "/sessions";
    default: {
      const unreachable: never = type;
      return unreachable;
    }
  }
}
