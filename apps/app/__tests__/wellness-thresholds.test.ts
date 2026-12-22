import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@repo/database";
import { beforeEach, expect, it, vi } from "vitest";
import { updateTeamWellnessLimit } from "@/features/settings/actions/settings-field-actions";
import type { WellnessLimits } from "@/lib/wellness-limits";

const team = vi.hoisted(() => ({
  findUniqueOrThrow: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
}));
vi.mock("@repo/database", () => ({
  database: { team },
  Prisma: { AnyNull: Symbol("AnyNull") },
}));
vi.mock("@repo/database/bootstrap", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    activeTeam: { id: "team", wellnessLimits: stored },
  }),
}));

let stored: WellnessLimits | null;
beforeEach(() => {
  vi.clearAllMocks();
  stored = null;
  team.findUniqueOrThrow.mockImplementation(async () => ({
    wellnessLimits: stored,
  }));

  team.update.mockImplementation(async ({ data }) => {
    stored = data.wellnessLimits;
  });
  team.updateMany.mockImplementation(async ({ where, data }) => {
    if (
      where.id !== "team" ||
      !isDeepStrictEqual(where.wellnessLimits.equals, stored ?? Prisma.AnyNull)
    ) {
      return { count: 0 };
    }
    stored = data.wellnessLimits;
    return { count: 1 };
  });
});

it("keeps both edits when two writers start from the same thresholds", async () => {
  const results = await Promise.all([
    updateTeamWellnessLimit({ metric: "energy", value: "3" }),
    updateTeamWellnessLimit({ metric: "soreness", value: "4" }),
  ]);
  expect(results).toEqual([{ success: true }, { success: true }]);
  expect(stored).toMatchObject({ energy: 3, soreness: 4 });
});

it("clears the last enabled threshold", async () => {
  await updateTeamWellnessLimit({ metric: "energy", value: "3" });
  expect(stored?.energy).toBe(3);
  expect(
    await updateTeamWellnessLimit({ metric: "energy", value: "" })
  ).toEqual({ success: true });
  expect(stored).toEqual({
    energy: null,
    soreness: null,
    recovery: null,
    sleepHours: null,
    sleepQuality: null,
  });
});

it("reports failure if every conditional update conflicts", async () => {
  team.updateMany.mockResolvedValue({ count: 0 });
  expect(
    await updateTeamWellnessLimit({ metric: "energy", value: "3" })
  ).toMatchObject({ success: false });
  expect(stored).toBeNull();
});
