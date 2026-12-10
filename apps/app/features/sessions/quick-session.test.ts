import { describe, expect, it } from "vitest";
import {
  buildDuplicateDraft,
  buildQuickSessionDraft,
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

describe("duplicate by drag", () => {
  it("keeps the clock time when moving to another day", () => {
    const target = sameTimeOnDay(
      new Date(2026, 11, 10, 18, 30),
      new Date(2026, 11, 15)
    );
    expect(target).toEqual(new Date(2026, 11, 15, 18, 30));
  });

  it("copies only type, title and time from the source", () => {
    const draft = buildDuplicateDraft(
      { type: "MATCH", title: "Final de copa" },
      new Date(2026, 11, 15, 20, 0)
    );
    expect(draft).toEqual({
      type: "MATCH",
      title: "Final de copa",
      startsAt: new Date(2026, 11, 15, 20, 0),
      endsAt: new Date(2026, 11, 15, 21, 35),
    });
  });
});
