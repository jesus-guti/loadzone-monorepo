import { describe, expect, it } from "vitest";
import {
  FULL_MATCH_LENGTH_DEFAULT,
  SHARED_SESSION_MINUTES_DEFAULT,
} from "../session-minutes";

describe("session minute defaults", () => {
  it("uses 80 shared minutes and a 95 minute match", () => {
    expect(SHARED_SESSION_MINUTES_DEFAULT).toBe(80);
    expect(FULL_MATCH_LENGTH_DEFAULT).toBe(95);
  });
});
