import { describe, expect, it } from "vitest";
import { formatYmd } from "@/lib/wall-clock";
import { parseYmd, selectedDay } from "./selected-day";

const sessions = [{ id: "s1", startsAt: "2026-12-23T18:00" }];

function day(pathname: string, date: string | null = null): string | null {
  const selected = selectedDay({ pathname, date, sessions });
  return selected ? formatYmd(selected) : null;
}

describe("selectedDay", () => {
  it("takes the date of a new session from the query", () => {
    expect(day("/sessions/new", "2026-12-20")).toBe("2026-12-20");
  });

  it("takes the day of the open session, also while editing", () => {
    expect(day("/sessions/s1")).toBe("2026-12-23");
    expect(day("/sessions/s1/edit")).toBe("2026-12-23");
  });

  it("selects nothing for an unloaded session or the plain calendar", () => {
    expect(day("/sessions/old")).toBeNull();
    expect(day("/sessions", "2026-12-20")).toBeNull();
  });

  it("rejects dates that are not real days", () => {
    expect(parseYmd("2026-02-31")).toBeNull();
    expect(parseYmd("mañana")).toBeNull();
    expect(parseYmd(undefined)).toBeNull();
  });
});
