import { describe, expect, it } from "vitest";
import {
  averageProgressPercent,
  buildWellnessSummary,
  getDailyPlayerState,
  getDailyStateLabel,
  getWellnessAlerts,
  listPendingPlayers,
  sortPlayersByWellnessPriority,
} from "@/features/wellness/components/team-wellness-workspace.utils";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessLimits } from "@/lib/wellness-limits";

function createPlayer(
  overrides: Partial<TeamWellnessPlayer> = {}
): TeamWellnessPlayer {
  return {
    id: "player_1",
    imageUrl: null,
    name: "Jugador Uno",
    status: "AVAILABLE",
    currentStreak: 0,
    injuryExemptOnEvaluatedDay: false,
    entries: [],
    stats: [],
    ...overrides,
  };
}

const emptyEntryFields = {
  recovery: null as number | null,
  energy: null as number | null,
  soreness: null as number | null,
  sleepHours: null as number | null,
  sleepQuality: null as number | null,
  rpe: null as number | null,
  duration: null as number | null,
  physioAlert: false,
};

describe("team wellness workspace utils", () => {
  const wellnessLimits: WellnessLimits = {
    recovery: 4,
    energy: 2,
    soreness: 4,
    sleepHours: 6,
    sleepQuality: 2,
  };

  it("marca alerta cuando el wellness cae por debajo de los limites", () => {
    const player = createPlayer({
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: 3,
          energy: 2,
          soreness: 4,
          sleepHours: 5,
          sleepQuality: 2,
          rpe: 7,
          duration: 90,
          preFilledAt: "2026-05-03T07:00:00.000Z",
          postFilledAt: "2026-05-03T21:00:00.000Z",
          physioAlert: false,
        },
      ],
    });

    expect(getWellnessAlerts(player.entries[0], wellnessLimits)).toEqual([
      { metric: "recovery", careRelevant: false, label: "Recuperación" },
      { metric: "energy", careRelevant: false, label: "Energía" },
      { metric: "soreness", careRelevant: true, label: "Agujetas" },
      { metric: "sleepHours", careRelevant: false, label: "Sueño" },
      {
        metric: "sleepQuality",
        careRelevant: false,
        label: "Calidad del sueño",
      },
    ]);
    expect(getDailyPlayerState(player, wellnessLimits)).toBe("ALERT");
  });

  it("distingue flags care-relevant de staff-only y no mezcla ACWR", () => {
    const player = createPlayer({
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: 3,
          energy: 4,
          soreness: 5,
          sleepHours: 8,
          sleepQuality: 4,
          rpe: 5,
          duration: 80,
          preFilledAt: "2026-05-03T07:00:00.000Z",
          postFilledAt: "2026-05-03T21:00:00.000Z",
          physioAlert: false,
        },
      ],
      stats: [{ riskLevel: "HIGH", acwr: 1.6 }],
    });

    const flags = getWellnessAlerts(player.entries[0], wellnessLimits);
    expect(flags.filter((flag) => flag.careRelevant)).toEqual([
      { metric: "soreness", careRelevant: true, label: "Agujetas" },
    ]);
    expect(flags.some((flag) => flag.metric === "recovery")).toBe(true);
    expect(getDailyPlayerState(player, wellnessLimits)).toBe("ALERT");
  });

  it("does not treat stored HIGH or CRITICAL risk as ALERT", () => {
    const player = createPlayer({
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: 8,
          energy: 4,
          soreness: 2,
          sleepHours: 8,
          sleepQuality: 4,
          rpe: 5,
          duration: 80,
          preFilledAt: "2026-05-03T07:00:00.000Z",
          postFilledAt: "2026-05-03T21:00:00.000Z",
          physioAlert: false,
        },
      ],
      stats: [{ riskLevel: "CRITICAL", acwr: 1.9 }],
    });

    expect(getDailyPlayerState(player, wellnessLimits)).toBe("COMPLETED");
  });

  it("still marks ALERT for physio when stored risk is low", () => {
    const player = createPlayer({
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: 8,
          energy: 4,
          soreness: 2,
          sleepHours: 8,
          sleepQuality: 4,
          rpe: 5,
          duration: 80,
          preFilledAt: "2026-05-03T07:00:00.000Z",
          postFilledAt: "2026-05-03T21:00:00.000Z",
          physioAlert: true,
        },
      ],
      stats: [{ riskLevel: "LOW", acwr: 0.9 }],
    });

    expect(getDailyPlayerState(player, wellnessLimits)).toBe("ALERT");
  });

  it("resume completitud y alertas del grupo filtrado", () => {
    const players = [
      createPlayer({
        id: "player_alert",
        entries: [
          {
            date: "2026-05-03T00:00:00.000Z",
            recovery: 3,
            energy: 3,
            soreness: 2,
            sleepHours: 7,
            sleepQuality: 4,
            rpe: 5,
            duration: 80,
            preFilledAt: "2026-05-03T07:00:00.000Z",
            postFilledAt: "2026-05-03T21:00:00.000Z",
            physioAlert: true,
          },
        ],
      }),
      createPlayer({
        id: "player_pending",
        entries: [
          {
            date: "2026-05-03T00:00:00.000Z",
            recovery: 7,
            energy: 4,
            soreness: 2,
            sleepHours: 8,
            sleepQuality: 4,
            rpe: null,
            duration: null,
            preFilledAt: "2026-05-03T07:00:00.000Z",
            postFilledAt: null,
            physioAlert: false,
          },
        ],
      }),
    ];

    expect(buildWellnessSummary(players, wellnessLimits)).toEqual({
      alertCount: 1,
      energyAverage: 3.5,
      pendingCount: 1,
      postCompletedCount: 1,
      preCompletedCount: 2,
      recoveryAverage: 5,
      sorenessAverage: 2,
    });
    expect(listPendingPlayers(players).map((player) => player.id)).toEqual([
      "player_pending",
    ]);
  });

  it("lista pendientes cuando falta pre o post (post esperado)", () => {
    const missingPre = createPlayer({
      id: "missing_pre",
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: null,
          energy: null,
          soreness: null,
          sleepHours: null,
          sleepQuality: null,
          rpe: null,
          duration: null,
          preFilledAt: null,
          postFilledAt: null,
          physioAlert: false,
        },
      ],
    });
    const complete = createPlayer({
      id: "complete",
      entries: [
        {
          date: "2026-05-03T00:00:00.000Z",
          recovery: 7,
          energy: 4,
          soreness: 2,
          sleepHours: 8,
          sleepQuality: 4,
          rpe: 5,
          duration: 80,
          preFilledAt: "2026-05-03T07:00:00.000Z",
          postFilledAt: "2026-05-03T21:00:00.000Z",
          physioAlert: false,
        },
      ],
    });

    expect(listPendingPlayers([missingPre, complete]).map((p) => p.id)).toEqual(
      ["missing_pre"]
    );
  });

  it("convierte medias a porcentaje de barra segun escala del formulario", () => {
    expect(averageProgressPercent(5, "recovery")).toBe(50);
    expect(averageProgressPercent(4, "energy")).toBe(80);
    expect(averageProgressPercent(2.5, "soreness")).toBe(50);
    expect(averageProgressPercent(null, "recovery")).toBeNull();
    expect(averageProgressPercent(12, "recovery")).toBe(100);
  });

  describe("wellness exemption day-state matrix (JES-53)", () => {
    it("marks active Injury with no entry as EXEMPTED (Exento)", () => {
      const player = createPlayer({
        status: "INJURED",
        injuryExemptOnEvaluatedDay: true,
        entries: [],
      });

      expect(getDailyPlayerState(player, wellnessLimits)).toBe("EXEMPTED");
      expect(getDailyStateLabel("EXEMPTED")).toBe("Exento");
    });

    it("prefers COMPLETED when injury-exempt player finishes voluntary check-in", () => {
      const player = createPlayer({
        status: "INJURED",
        injuryExemptOnEvaluatedDay: true,
        entries: [
          {
            date: "2026-05-03T00:00:00.000Z",
            ...emptyEntryFields,
            recovery: 7,
            energy: 4,
            soreness: 2,
            sleepHours: 8,
            sleepQuality: 4,
            preFilledAt: "2026-05-03T07:00:00.000Z",
            postFilledAt: "2026-05-03T21:00:00.000Z",
          },
        ],
      });

      expect(getDailyPlayerState(player, wellnessLimits)).toBe("COMPLETED");
    });

    it("keeps partial voluntary check-in as EXEMPTED (not Pendiente)", () => {
      const player = createPlayer({
        status: "INJURED",
        injuryExemptOnEvaluatedDay: true,
        entries: [
          {
            date: "2026-05-03T00:00:00.000Z",
            ...emptyEntryFields,
            recovery: 7,
            energy: 4,
            preFilledAt: "2026-05-03T07:00:00.000Z",
            postFilledAt: null,
          },
        ],
      });

      expect(getDailyPlayerState(player, wellnessLimits)).toBe("EXEMPTED");
    });

    it("lets ALERT win over exemption when voluntary entry has alert signals", () => {
      const player = createPlayer({
        status: "INJURED",
        injuryExemptOnEvaluatedDay: true,
        entries: [
          {
            date: "2026-05-03T00:00:00.000Z",
            recovery: 3,
            energy: 4,
            soreness: 2,
            sleepHours: 8,
            sleepQuality: 4,
            rpe: 5,
            duration: 80,
            preFilledAt: "2026-05-03T07:00:00.000Z",
            postFilledAt: "2026-05-03T21:00:00.000Z",
            physioAlert: false,
          },
        ],
      });

      expect(getDailyPlayerState(player, wellnessLimits)).toBe("ALERT");
    });

    it("does not exempt from Pain Alert alone (no Injury interval flag)", () => {
      const player = createPlayer({
        status: "AVAILABLE",
        injuryExemptOnEvaluatedDay: false,
        entries: [],
      });

      expect(getDailyPlayerState(player, wellnessLimits)).toBe("NOT_COMPLETED");
      expect(getDailyStateLabel("NOT_COMPLETED")).toBe("Pendiente");
    });

    it("excludes EXEMPTED players from pendingCount", () => {
      const players = [
        createPlayer({
          id: "exempt",
          status: "INJURED",
          injuryExemptOnEvaluatedDay: true,
          entries: [],
        }),
        createPlayer({
          id: "pending",
          injuryExemptOnEvaluatedDay: false,
          entries: [],
        }),
        createPlayer({
          id: "done",
          injuryExemptOnEvaluatedDay: false,
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 7,
              energy: 4,
              soreness: 1,
              sleepHours: 8,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: "2026-05-03T21:00:00.000Z",
            },
          ],
        }),
      ];

      expect(buildWellnessSummary(players, wellnessLimits).pendingCount).toBe(
        1
      );
    });
  });

  it("orders alerts, then injured or ill, then other completed check-ins, then players who have not filled in", () => {
    const twoAlertEntry = {
      date: "2026-05-03T00:00:00.000Z",
      ...emptyEntryFields,
      recovery: 3,
      energy: 1,
      soreness: 1,
      sleepHours: 8,
      sleepQuality: 4,
      preFilledAt: "2026-05-03T07:00:00.000Z",
      postFilledAt: "2026-05-03T21:00:00.000Z",
    };
    const oneAlertEntry = {
      date: "2026-05-03T00:00:00.000Z",
      ...emptyEntryFields,
      recovery: 3,
      energy: 4,
      soreness: 1,
      sleepHours: 8,
      sleepQuality: 4,
      preFilledAt: "2026-05-03T07:00:00.000Z",
      postFilledAt: "2026-05-03T21:00:00.000Z",
    };

    const sorted = sortPlayersByWellnessPriority(
      [
        createPlayer({
          id: "none_zeta",
          name: "Zeta Sin Datos",
          status: "AVAILABLE",
          entries: [],
        }),
        createPlayer({
          id: "one_alert_healthy",
          name: "Berta Alerta",
          status: "AVAILABLE",
          entries: [oneAlertEntry],
        }),
        createPlayer({
          id: "two_alerts",
          name: "Ana Dos Alertas",
          status: "AVAILABLE",
          entries: [twoAlertEntry],
        }),
        createPlayer({
          id: "injured_no_alerts",
          name: "Carlos Lesionado",
          status: "INJURED",
          entries: [],
        }),
        createPlayer({
          id: "injured_filled_ok",
          name: "Luis Leve",
          status: "INJURED",
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 8,
              energy: 5,
              soreness: 1,
              sleepHours: 8,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: "2026-05-03T21:00:00.000Z",
            },
          ],
        }),
        createPlayer({
          id: "ill_no_entry",
          name: "Eva Enferma",
          status: "ILL",
          entries: [],
        }),
        createPlayer({
          id: "partial_pending",
          name: "Pablo Parcial",
          status: "AVAILABLE",
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 7,
              energy: 4,
              soreness: 3,
              sleepHours: 8,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: null,
            },
          ],
        }),
        createPlayer({
          id: "one_alert_ill",
          name: "Ana Alerta",
          status: "ILL",
          entries: [oneAlertEntry],
        }),
        createPlayer({
          id: "high_risk",
          name: "Aaron Riesgo",
          status: "AVAILABLE",
          entries: [],
          stats: [{ riskLevel: "CRITICAL", acwr: 2 }],
        }),
        createPlayer({
          id: "worse_soreness",
          name: "Zoe Agujetas",
          status: "AVAILABLE",
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 7,
              energy: 4,
              soreness: 3,
              sleepHours: 8,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: "2026-05-03T21:00:00.000Z",
            },
          ],
        }),
        createPlayer({
          id: "worse_sleep",
          name: "Nora Sueño",
          status: "AVAILABLE",
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 7,
              energy: 4,
              soreness: 1,
              sleepHours: 6.5,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: "2026-05-03T21:00:00.000Z",
            },
          ],
        }),
        createPlayer({
          id: "healthy_alpha",
          name: "Alba Sana",
          status: "AVAILABLE",
          entries: [
            {
              date: "2026-05-03T00:00:00.000Z",
              ...emptyEntryFields,
              recovery: 7,
              energy: 4,
              soreness: 1,
              sleepHours: 8,
              sleepQuality: 4,
              preFilledAt: "2026-05-03T07:00:00.000Z",
              postFilledAt: "2026-05-03T21:00:00.000Z",
            },
          ],
        }),
      ],
      wellnessLimits
    );

    expect(sorted.map((player) => player.id)).toEqual([
      "two_alerts",
      "one_alert_ill",
      "one_alert_healthy",
      "injured_filled_ok",
      "injured_no_alerts",
      "ill_no_entry",
      "worse_soreness",
      "worse_sleep",
      "healthy_alpha",
      "partial_pending",
      "high_risk",
      "none_zeta",
    ]);
  });
});
