import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  findActiveSeasonIdForTeam: vi.fn(),
  recomputeAndPersistPlayerStreak: vi.fn(),
  syncPlayerStatusFromInjuries: vi.fn(),
  evaluateAndEmitCareAlert: vi.fn(),
  playerFindFirst: vi.fn(),
  injuryCreate: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: stubs.revalidatePath,
}));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database/recompute-player-streak", () => ({
  findActiveSeasonIdForTeam: stubs.findActiveSeasonIdForTeam,
  recomputeAndPersistPlayerStreak: stubs.recomputeAndPersistPlayerStreak,
}));

vi.mock("@repo/database/injury-status", () => ({
  syncPlayerStatusFromInjuries: stubs.syncPlayerStatusFromInjuries,
}));

vi.mock("@repo/database/care-alerts", () => ({
  evaluateAndEmitCareAlert: stubs.evaluateAndEmitCareAlert,
  PLAYER_CARE_CONFIRM_MESSAGE: "Tu equipo ya lo tiene",
}));

vi.mock("@repo/database", () => ({
  database: {
    player: { findFirst: stubs.playerFindFirst },
    injury: {
      findFirst: vi.fn(),
      create: stubs.injuryCreate,
      update: vi.fn(),
    },
  },
}));

import { createInjury } from "@/features/injuries/actions/injury-actions";

const noopPrev = { success: false } as const;

function staffFixture() {
  return {
    user: { id: "user_staff" },
    membershipId: "mem_1",
    club: { id: "club_1", name: "Club", logoUrl: null },
    activeTeam: {
      id: "team_1",
      name: "A",
      timezone: "Europe/Madrid",
    },
    activeSeason: { id: "season_1" },
  };
}

describe("createInjury Care Alert contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubs.getCurrentStaffContext.mockResolvedValue(staffFixture());
    stubs.findActiveSeasonIdForTeam.mockResolvedValue("season_1");
    stubs.recomputeAndPersistPlayerStreak.mockResolvedValue(undefined);
    stubs.syncPlayerStatusFromInjuries.mockResolvedValue("INJURED");
  });

  it("createInjury creates Injury and never calls evaluateAndEmitCareAlert", async () => {
    stubs.playerFindFirst.mockResolvedValue({ id: "player_1" });
    stubs.injuryCreate.mockResolvedValue({ id: "inj_1" });

    const fd = new FormData();
    fd.set("playerId", "player_1");
    fd.set("startDate", "2026-08-04");
    fd.set("cause", "Esguince");
    fd.set("regionIds", JSON.stringify(["ANKLE_L"]));

    const result = await createInjury(noopPrev, fd);

    expect(result).toEqual({ success: true, injuryId: "inj_1" });
    expect(stubs.injuryCreate).toHaveBeenCalledTimes(1);
    expect(stubs.evaluateAndEmitCareAlert).not.toHaveBeenCalled();
  });
});
