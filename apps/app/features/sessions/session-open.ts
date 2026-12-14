export type CreatedSessionType = "TRAINING" | "MATCH";

/** The session page. For a match, that page is the lineup. */
export function sessionOpenHref(sessionId: string): string {
  return `/sessions/${sessionId}`;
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
