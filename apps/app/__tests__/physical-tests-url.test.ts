import { describe, expect, it } from "vitest";
import {
  newSessionHref,
  parseTestsSearchParams,
  testsHref,
} from "@/features/physical-tests/url";

const today = "2026-12-23";

describe("tests page URL", () => {
  it("reads the test and the day", () => {
    expect(
      parseTestsSearchParams({ test: "sprint_10m", fecha: "2026-12-16" }, today)
    ).toEqual({ kind: "SPRINT_10M", date: "2026-12-16" });
  });

  it.each([
    {},
    { test: "yoyo", fecha: "ayer" },
    { test: ["peso"], fecha: ["2026-12-16"] },
    { fecha: "2026-12-24" },
    { fecha: "2026-02-30" },
  ])("falls back to CMJ and today for %j", (params) => {
    expect(parseTestsSearchParams(params, today)).toEqual({
      kind: "CMJ",
      date: today,
    });
  });

  it("builds links with an optional day", () => {
    expect(testsHref("BODY_WEIGHT")).toBe("/tests?test=body_weight");
    expect(testsHref("CMJ", "2026-12-16")).toBe(
      "/tests?test=cmj&fecha=2026-12-16"
    );
  });

  it("carries the test and the day to a new session", () => {
    expect(newSessionHref("CMJ")).toBe("/sessions/new?test=cmj");
    expect(newSessionHref("CMJ", "2026-12-30")).toBe(
      "/sessions/new?date=2026-12-30&test=cmj"
    );
    expect(newSessionHref(null, "2026-12-30")).toBe(
      "/sessions/new?date=2026-12-30"
    );
  });
});
