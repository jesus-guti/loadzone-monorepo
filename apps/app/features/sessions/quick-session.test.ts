import { describe, expect, it } from "vitest";
import {
  buildQuickSessionDraft,
  movedSessionWindow,
  sameTimeOnDay,
} from "./quick-session";

const MINUTE_MS = 60_000;

describe("quick session draft", () => {
  it("titles a training Entrenamiento and ends it 80 minutes after it starts", () => {
    const startsAt = new Date(2026, 11, 10, 18, 30);
    const draft = buildQuickSessionDraft("TRAINING", startsAt);
    expect(draft.title).toBe("Entrenamiento");
    expect(draft.type).toBe("TRAINING");
    expect((draft.endsAt.getTime() - startsAt.getTime()) / MINUTE_MS).toBe(80);
  });

  it("titles a match Partido and ends it 95 minutes after it starts", () => {
    const startsAt = new Date(2026, 11, 13, 11, 0);
    const draft = buildQuickSessionDraft("MATCH", startsAt);
    expect(draft.title).toBe("Partido");
    expect((draft.endsAt.getTime() - startsAt.getTime()) / MINUTE_MS).toBe(95);
  });
});

describe("move by drag", () => {
  it("keeps the clock time when the day changes", () => {
    const target = sameTimeOnDay(
      new Date(2026, 11, 10, 18, 30),
      new Date(2026, 11, 15)
    );
    expect(target).toEqual(new Date(2026, 11, 15, 18, 30));
  });

  it("keeps a custom duration instead of the type default", () => {
    const startsAt = new Date(2026, 11, 10, 18, 30);
    const endsAt = new Date(startsAt.getTime() + 50 * MINUTE_MS);
    const targetStart = new Date(2026, 11, 15, 18, 30);
    expect(movedSessionWindow({ startsAt, endsAt }, targetStart)).toEqual({
      startsAt: targetStart,
      endsAt: new Date(targetStart.getTime() + 50 * MINUTE_MS),
    });
  });
});
