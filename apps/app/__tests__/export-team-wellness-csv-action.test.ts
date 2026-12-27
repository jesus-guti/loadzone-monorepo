import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffContext } from "@/lib/auth-context";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  dailyEntryFindMany: vi.fn(),
  versionFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database", () => ({
  database: {
    dailyEntry: {
      findMany: stubs.dailyEntryFindMany,
    },
    questionnaireVersion: {
      findUnique: stubs.versionFindUnique,
    },
  },
}));

import { exportTeamWellnessCsv } from "@/features/wellness/actions/export-team-wellness-csv";
import { TEAM_WELLNESS_CSV_HEADERS } from "@/features/wellness/lib/team-wellness-csv";

function staffFixture(): StaffContext {
  return {
    membershipId: "mem-1",
    user: { id: "user-1" },
    activeTeam: {
      id: "team-1",
      name: "Juvenil A",
      timezone: "Europe/Madrid",
    },
  } as StaffContext;
}

describe("exportTeamWellnessCsv", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refuses export without an active Team", async () => {
    stubs.getCurrentStaffContext.mockResolvedValue(null);
    const result = await exportTeamWellnessCsv("2026-08-01", "2026-08-31");
    expect(result).toEqual({ ok: false, error: "No autorizado." });
    expect(stubs.dailyEntryFindMany).not.toHaveBeenCalled();
  });

  it("refuses an inverted date range", async () => {
    stubs.getCurrentStaffContext.mockResolvedValue(staffFixture());
    const result = await exportTeamWellnessCsv("2026-08-31", "2026-08-01");
    expect(result).toEqual({
      ok: false,
      error: "El rango de fechas no es válido.",
    });
    expect(stubs.dailyEntryFindMany).not.toHaveBeenCalled();
  });

  it("returns a headers-only CSV and season-scoped filename for zero rows", async () => {
    stubs.getCurrentStaffContext.mockResolvedValue(staffFixture());
    stubs.dailyEntryFindMany.mockResolvedValue([]);

    const result = await exportTeamWellnessCsv("2026-08-01", "2026-08-31");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.files).toHaveLength(1);
    expect(result.files[0]?.filename).toBe(
      "wellness-juvenil-a-2026-08-01-2026-08-31.csv"
    );
    expect(result.files[0]?.csv).toContain(TEAM_WELLNESS_CSV_HEADERS.join(";"));
    expect(stubs.dailyEntryFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          player: { teamId: "team-1" },
        }),
      })
    );
    expect(stubs.dailyEntryFindMany.mock.calls[0]?.[0]?.where?.player).toEqual({
      teamId: "team-1",
    });
    expect(
      stubs.dailyEntryFindMany.mock.calls[0]?.[0]?.where?.seasonId
    ).toBeUndefined();
  });

  it("splits Questionnaire Versions into separate files with their own custom columns", async () => {
    stubs.getCurrentStaffContext.mockResolvedValue(staffFixture());
    const entry = (date: string, versionId: string, answers: unknown[]) => ({
      date: new Date(`${date}T00:00:00.000Z`),
      recovery: 7,
      energy: null,
      soreness: null,
      sleepHours: null,
      sleepQuality: null,
      rpe: 6,
      duration: null,
      physioAlert: false,
      preFilledAt: null,
      postFilledAt: null,
      questionnaireVersionId: versionId,
      answers,
      player: { name: "Ana" },
      season: { name: "2026/2027" },
    });
    stubs.dailyEntryFindMany.mockResolvedValue([
      entry("2026-08-01", "v1", []),
      entry("2026-08-02", "v2", [{ itemId: "i-mot", value: 4 }]),
    ]);
    const item = ({
      id,
      form,
      order,
      key,
      metricKey,
      label,
    }: {
      id: string;
      form: string;
      order: number;
      key: string;
      metricKey: string | null;
      label: string;
    }) => ({
      id,
      form,
      order,
      questionKey: key,
      metricKey,
      type: "SCALE",
      label,
      helpText: null,
      required: true,
      minValue: 1,
      maxValue: 5,
      step: 1,
      options: null,
      presentation: null,
    });
    stubs.versionFindUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === "v1"
            ? {
                id: "v1",
                number: 1,
                publishedAt: new Date(),
                presetCode: "long",
                items: [
                  item({
                    id: "i-rec",
                    form: "PRE",
                    order: 1,
                    key: "recovery",
                    metricKey: "recovery",
                    label: "Recuperación",
                  }),
                ],
              }
            : {
                id: "v2",
                number: 2,
                publishedAt: new Date(),
                presetCode: null,
                items: [
                  item({
                    id: "i-rec2",
                    form: "PRE",
                    order: 1,
                    key: "recovery",
                    metricKey: "recovery",
                    label: "Recuperación",
                  }),
                  item({
                    id: "i-mot",
                    form: "PRE",
                    order: 2,
                    key: "q_motivacion1",
                    metricKey: null,
                    label: "Motivación",
                  }),
                ],
              }
        )
    );

    const result = await exportTeamWellnessCsv("2026-08-01", "2026-08-31");
    if (!result.ok) {
      throw new Error("expected ok");
    }
    expect(result.files.map((file) => file.filename)).toEqual([
      "wellness-juvenil-a-2026-08-01-2026-08-31-cuestionario-v1.csv",
      "wellness-juvenil-a-2026-08-01-2026-08-31-cuestionario-v2.csv",
    ]);
    expect(result.files[0]?.csv).not.toContain("Motivación");
    const [header, row] = (result.files[1]?.csv ?? "")
      .replace("\uFEFF", "")
      .split("\r\n");
    expect(header?.endsWith(";Motivación")).toBe(true);
    expect(row?.endsWith(";4")).toBe(true);
  });
});
