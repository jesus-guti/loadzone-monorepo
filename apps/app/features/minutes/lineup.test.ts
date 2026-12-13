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
  const roster = new Set(["a", "b", "c", "d"]);

  it("swaps two starters instead of repeating one", () => {
    const slots = toSlots(["a", "b"], roster);
    const bench: readonly string[] = ["c"];
    const next = assignSlot(slots, bench, 0, "b");
    expect(next.slots.slice(0, 2)).toEqual(["b", "a"]);
    expect(slots.slice(0, 2)).toEqual(["a", "b"]);
  });

  it("moves a bench player into an empty slot and takes them off the bench", () => {
    const slots = toSlots(["a"], roster);
    const bench: readonly string[] = ["b", "c"];
    const next = assignSlot(slots, bench, 2, "b");
    expect(next.slots[0]).toBe("a");
    expect(next.slots[2]).toBe("b");
    expect(next.bench).toEqual(["c"]);
    expect(bench).toEqual(["b", "c"]);
  });

  it("appends the displaced starter when a bench player takes their slot", () => {
    const slots = toSlots(["a", "b"], roster);
    const bench: readonly string[] = ["c", "d"];
    const next = assignSlot(slots, bench, 0, "c");
    expect(next.slots.slice(0, 2)).toEqual(["c", "b"]);
    expect(next.bench).toEqual(["d", "a"]);
  });

  it("swaps two pitch slots and keeps the same bench", () => {
    const slots = toSlots(["a", "b"], roster);
    const bench: readonly string[] = ["c"];
    const next = assignSlot(slots, bench, 1, "a");
    expect(next.slots.slice(0, 2)).toEqual(["b", "a"]);
    expect(next.bench).toBe(bench);
  });

  it("returns the same slots and bench when the drop misses a slot", () => {
    const slots = toSlots(["a"], roster);
    const bench: readonly string[] = ["b"];
    const outside = assignSlot(slots, bench, null, "b");
    expect(outside.slots).toBe(slots);
    expect(outside.bench).toBe(bench);
    const pastEleven = assignSlot(slots, bench, 11, "b");
    expect(pastEleven.slots).toBe(slots);
    expect(pastEleven.bench).toBe(bench);
    const fraction = assignSlot(slots, bench, 1.5, "b");
    expect(fraction.slots).toBe(slots);
    expect(fraction.bench).toBe(bench);
  });

  it("clears a slot and leaves the bench unchanged", () => {
    const slots = toSlots(["a"], roster);
    const bench: readonly string[] = ["b"];
    const cleared = assignSlot(slots, bench, 0, null);
    expect(cleared.slots[0]).toBeNull();
    expect(cleared.bench).toBe(bench);
    expect(slots[0]).toBe("a");
    const alreadyEmpty = assignSlot(slots, bench, 4, null);
    expect(alreadyEmpty.slots).toBe(slots);
    expect(alreadyEmpty.bench).toBe(bench);
  });

  it("moves a starter into an empty slot and keeps the same bench", () => {
    const slots = toSlots(["a", "b"], roster);
    const bench: readonly string[] = ["c"];
    const next = assignSlot(slots, bench, 4, "a");
    expect(next.slots[0]).toBeNull();
    expect(next.slots[1]).toBe("b");
    expect(next.slots[4]).toBe("a");
    expect(next.bench).toBe(bench);
    const samePlace = assignSlot(next.slots, next.bench, 4, "a");
    expect(samePlace.slots).toBe(next.slots);
    expect(samePlace.bench).toBe(next.bench);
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
