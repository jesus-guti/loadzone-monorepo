import { describe, expect, it } from "vitest";
import {
  assignSlot,
  formationLines,
  initials,
  shortName,
  substitutionError,
  toSlots,
} from "./lineup";

const eleven = Array.from({ length: 11 }, (_, index) => `s${index}`);

describe("formationLines", () => {
  it("splits the eleven slots from goalkeeper to attack", () => {
    const lines = formationLines("F_4_2_3_1");
    expect(lines.map((line) => line.length)).toEqual([1, 4, 2, 3, 1]);
    expect(lines.flat()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

describe("toSlots", () => {
  it("leaves the slot of a player who left the roster empty", () => {
    const slots = toSlots(["a", "gone", "c"], new Set(["a", "c"]));
    expect(slots).toHaveLength(11);
    expect(slots.slice(0, 4)).toEqual(["a", null, "c", null]);
  });
});

describe("assignSlot", () => {
  it("swaps two starters instead of repeating one", () => {
    const slots = assignSlot(toSlots(["a", "b"], new Set(["a", "b"])), 0, "b");
    expect(slots.slice(0, 2)).toEqual(["b", "a"]);
  });
});

describe("substitutionError", () => {
  const check = (
    substitutions: Parameters<typeof substitutionError>[0]["substitutions"]
  ) =>
    substitutionError({
      starterIds: eleven,
      benchIds: ["b1", "b2"],
      substitutions,
    });

  it("accepts changes in any order, including a substitute leaving later", () => {
    expect(
      check([
        { minute: 80, playerOutId: "b1", playerInId: "b2" },
        { minute: 60, playerOutId: "s0", playerInId: "b1" },
      ])
    ).toBeNull();
  });

  it("rejects an exit by someone who is not on the pitch", () => {
    expect(
      check([{ minute: 60, playerOutId: "b1", playerInId: "b2" }])
    ).not.toBeNull();
  });

  it("rejects an entry by a starter or by someone already used", () => {
    expect(
      check([{ minute: 60, playerOutId: "s0", playerInId: "s1" }])
    ).not.toBeNull();
    expect(
      check([
        { minute: 60, playerOutId: "s0", playerInId: "b1" },
        { minute: 70, playerOutId: "s1", playerInId: "b1" },
      ])
    ).not.toBeNull();
  });
});

describe("shortName", () => {
  it("keeps the first name and the initial of the next word", () => {
    expect(shortName("Marcos Gil Pérez")).toBe("Marcos G.");
    expect(shortName("Iván")).toBe("Iván");
  });
});

describe("initials", () => {
  it("uses the first letter of the first two words", () => {
    expect(initials("Marcos Gil Pérez")).toBe("MG");
    expect(initials("Ana García")).toBe("AG");
    expect(initials("Iván")).toBe("I");
    expect(initials("   ")).toBe("?");
  });
});
