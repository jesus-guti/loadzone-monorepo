import { describe, expect, it } from "vitest";
import { nameInitials } from "../lib/name-initials";

describe("name initials", () => {
  it("uses the first letter of the first two words", () => {
    expect(nameInitials("Marcos Gil Pérez")).toBe("MG");
    expect(nameInitials("Ana García")).toBe("AG");
    expect(nameInitials("Iván")).toBe("I");
    expect(nameInitials("   ")).toBe("");
    expect(nameInitials("")).toBe("");
  });
});
