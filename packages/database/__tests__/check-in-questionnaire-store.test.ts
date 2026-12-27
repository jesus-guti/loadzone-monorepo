import { describe, expect, it } from "vitest";
import { toVersionItem } from "../check-in-questionnaire-store";
import type { Prisma } from "../generated/client";

function readPresentation(presentation: Prisma.JsonValue) {
  return toVersionItem({
    id: "item",
    form: "PRE",
    order: 0,
    questionKey: "recovery",
    metricKey: "recovery",
    type: "SCALE",
    label: "Recovery",
    helpText: null,
    required: true,
    minValue: null,
    maxValue: null,
    step: null,
    options: null,
    presentation,
  }).presentation;
}

describe("stored scale presentation", () => {
  it.each([
    { kind: "digits" },
    { kind: "icons", icon: "heart", lowLabel: "Low", highLabel: "High" },
    { kind: "letters", highLabel: "x".repeat(40) },
  ])("reads $kind", (value) => {
    expect(readPresentation(value)).toEqual(value);
  });

  it.each([
    null,
    "icons",
    [],
    {},
    { kind: "unknown" },
    { kind: "icons", icon: "moon" },
    { kind: "letters", lowLabel: 42 },
    { kind: "digits", highLabel: "x".repeat(41) },
  ])("falls back to null for %j", (value) => {
    expect(readPresentation(value)).toBeNull();
  });

  it("only exposes fields defined by the draft schema", () => {
    expect(readPresentation({ kind: "icons", extra: true })).toEqual({
      kind: "icons",
    });
  });
});
