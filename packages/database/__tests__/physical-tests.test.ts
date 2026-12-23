import { describe, expect, it } from "vitest";
import {
  formatTestDelta,
  formatTestValue,
  isPhysicalTestKind,
  meanAttempt,
  PHYSICAL_TEST_KINDS,
  parseTestValue,
  testAttemptsError,
  testListLabel,
} from "../physical-tests";

describe("physical test registry", () => {
  it("lists the tests in the order staff see them", () => {
    expect(PHYSICAL_TEST_KINDS).toEqual([
      "CMJ",
      "SPRINT_10M",
      "SPRINT_20M",
      "HORIZONTAL_JUMP",
      "COURSE_NAVETTE",
      "YO_YO",
      "COOPER",
      "IFT_30_15",
      "BANGSBO",
      "RSA",
      "BODY_WEIGHT",
    ]);
  });

  it("recognises only its own kinds", () => {
    expect(isPhysicalTestKind("BODY_WEIGHT")).toBe(true);
    expect(isPhysicalTestKind("cmj")).toBe(false);
    expect(isPhysicalTestKind("toString")).toBe(false);
    expect(isPhysicalTestKind(undefined)).toBe(false);
  });
});

describe("parseTestValue", () => {
  it.each([
    ["CMJ", "34,5", 34.5],
    ["CMJ", "34.5", 34.5],
    ["CMJ", " 34 ", 34],
    ["SPRINT_10M", "1,82", 1.82],
    ["SPRINT_20M", "7", 7],
    ["HORIZONTAL_JUMP", "215", 215],
    ["BODY_WEIGHT", "25,0", 25],
    ["COURSE_NAVETTE", "10,5", 10.5],
    ["YO_YO", "1840", 1840],
    ["COOPER", "2950", 2950],
    ["IFT_30_15", "19,5", 19.5],
    ["BANGSBO", "7,12", 7.12],
    ["RSA", "7,35", 7.35],
  ] as const)("reads %s %j", (kind, raw, value) => {
    expect(parseTestValue(kind, raw)).toEqual({ status: "valid", value });
  });

  it.each(["", "   "])("treats %j as empty", (raw) => {
    expect(parseTestValue("CMJ", raw)).toEqual({ status: "empty" });
  });

  it.each([
    "abc",
    "34cm",
    "-34",
    "34,",
    ",5",
    "1e2",
    "1.234,5",
    "3 4",
  ])("rejects %j as not a number", (raw) => {
    expect(parseTestValue("CMJ", raw)).toEqual({
      status: "invalid",
      message: "Escribe solo un número",
    });
  });

  it.each([
    ["SPRINT_10M", "0,99", "Entre 1,00 y 4,00 s"],
    ["SPRINT_10M", "4,01", "Entre 1,00 y 4,00 s"],
    ["CMJ", "101", "Entre 5,0 y 100,0 cm"],
    ["COURSE_NAVETTE", "22", "Entre 1,0 y 21,0 palier"],
    ["COOPER", "2,9", "Sin decimales"],
    ["HORIZONTAL_JUMP", "2", "Entre 50 y 400 cm"],
    ["SPRINT_10M", "1,823", "Máximo 2 decimales"],
    ["CMJ", "34,25", "Máximo 1 decimal"],
    ["HORIZONTAL_JUMP", "215,5", "Sin decimales"],
    ["BODY_WEIGHT", "1.000", "Máximo 1 decimal"],
    ["HORIZONTAL_JUMP", "1.000", "Sin decimales"],
  ] as const)("rejects %s %j", (kind, raw, message) => {
    expect(parseTestValue(kind, raw)).toEqual({ status: "invalid", message });
  });
});

describe("attempts", () => {
  it.each([
    ["CMJ", [34.5], 34.5],
    ["CMJ", [34, 35.2, 33.1], 34.1],
    ["SPRINT_10M", [1.82, 1.85], 1.84],
    ["SPRINT_10M", [1.01, 1.02], 1.02],
    ["HORIZONTAL_JUMP", [210, 215], 213],
    ["CMJ", [], null],
  ] as const)("averages %s %j", (kind, attempts, mean) => {
    expect(meanAttempt(kind, attempts)).toBe(mean);
  });

  it("limits how many attempts a result holds and checks each one", () => {
    expect(testAttemptsError("CMJ", [34, 35, 36])).toBeNull();
    expect(testAttemptsError("CMJ", [34, 35, 36, 37])).toBe(
      "Máximo 3 intentos"
    );
    expect(testAttemptsError("BODY_WEIGHT", [70, 71])).toBe("Máximo 1 intento");
    expect(testAttemptsError("CMJ", [34, 340])).toBe("Entre 5,0 y 100,0 cm");
  });
});

describe("formatting", () => {
  it("writes values with a comma and the precision of the test", () => {
    expect(formatTestValue("CMJ", 34)).toBe("34,0");
    expect(formatTestValue("SPRINT_10M", 1.8)).toBe("1,80");
    expect(formatTestValue("HORIZONTAL_JUMP", 215)).toBe("215");
  });

  it("names planned tests in registry order", () => {
    expect(testListLabel(["BODY_WEIGHT", "CMJ"])).toBe("CMJ, Peso");
    expect(testListLabel([])).toBeNull();
  });

  it("signs deltas and survives float subtraction", () => {
    expect(formatTestDelta("CMJ", 34.2 - 33)).toBe("+1,2 cm");
    expect(formatTestDelta("SPRINT_10M", 1.78 - 1.82)).toBe("−0,04 s");
    expect(formatTestDelta("HORIZONTAL_JUMP", -5)).toBe("−5 cm");
    expect(formatTestDelta("CMJ", 0.3 - (0.1 + 0.2))).toBe("sin cambio");
    expect(formatTestDelta("BODY_WEIGHT", 0)).toBe("sin cambio");
  });
});
