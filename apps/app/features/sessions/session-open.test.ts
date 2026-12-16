import { describe, expect, it } from "vitest";
import { calendarSessionHref } from "./session-open";

const now = new Date("2026-12-14T18:00:00.000Z");
const earlier = new Date("2026-12-14T16:00:00.000Z");
const later = new Date("2026-12-14T20:00:00.000Z");

const training = {
  id: "s1",
  type: "TRAINING" as const,
  status: "SCHEDULED" as const,
  startsAt: earlier,
  sharedMinutes: null,
};

describe("calendarSessionHref", () => {
  it("opens the minutes question for a started training with no minutes", () => {
    expect(calendarSessionHref(training, now)).toBe("/sessions/s1/minutos");
  });

  it("opens the session once the training has its minutes", () => {
    expect(calendarSessionHref({ ...training, sharedMinutes: 75 }, now)).toBe(
      "/sessions/s1"
    );
  });

  it("opens the session for a training that has not started", () => {
    expect(calendarSessionHref({ ...training, startsAt: later }, now)).toBe(
      "/sessions/s1"
    );
  });

  it("opens the session for a cancelled training", () => {
    expect(calendarSessionHref({ ...training, status: "CANCELLED" }, now)).toBe(
      "/sessions/s1"
    );
  });

  it("opens the session for a match, which is its lineup", () => {
    expect(calendarSessionHref({ ...training, type: "MATCH" }, now)).toBe(
      "/sessions/s1"
    );
  });
});
