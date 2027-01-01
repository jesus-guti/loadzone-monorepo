import { catapultCsv } from "@repo/football-data/__tests__/catapult-fixture";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";

type StoredLoad = {
  teamSessionId: string;
  playerId: string;
  provider: string;
  split: string;
  minutesPlayed: number;
  distanceM: number;
};

type StoredAlias = {
  teamId: string;
  provider: string;
  normalizedName: string;
  playerId: string;
};

type StoredSession = {
  teamId: string;
  title: string;
  startsAt: Date;
  status: string;
  type: string;
  sharedMinutes: number | null;
  appliesToAllPlayers: boolean;
  playerLinks: { playerId: string }[];
  attendance: {
    playerId: string;
    status: string;
    minutesPlayed: number | null;
  }[];
  lineup: { id: string } | null;
};

type Store = {
  sessions: Map<string, StoredSession>;
  players: { id: string; teamId: string; name: string }[];
  loads: StoredLoad[];
  aliases: StoredAlias[];
  teamId: string;
  revalidatePath: Mock;
};

const store = vi.hoisted(
  (): Store => ({
    sessions: new Map(),
    players: [],
    loads: [],
    aliases: [],
    teamId: "team-1",
    revalidatePath: vi.fn(),
  })
);

vi.mock("next/cache", () => ({ revalidatePath: store.revalidatePath }));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({ activeTeam: { id: store.teamId } }),
}));

vi.mock("@repo/database", () => {
  const matching = (where: { teamSessionId: string; provider: string }) =>
    store.loads.filter(
      (load) =>
        load.teamSessionId === where.teamSessionId &&
        load.provider === where.provider
    );
  const database = {
    teamSession: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; teamId: string };
      }) => {
        const session = store.sessions.get(where.id);
        return session?.teamId === where.teamId &&
          session.status !== "CANCELLED"
          ? session
          : null;
      },
    },
    player: {
      findMany: async ({ where }: { where: { teamId: string } }) =>
        store.players
          .filter((player) => player.teamId === where.teamId)
          .sort((a, b) => a.name.localeCompare(b.name)),
    },
    playerAlias: {
      findMany: async ({
        where,
      }: {
        where: { teamId: string; normalizedName: { in: string[] } };
      }) =>
        store.aliases.filter(
          (alias) =>
            alias.teamId === where.teamId &&
            where.normalizedName.in.includes(alias.normalizedName)
        ),
      upsert: async ({ create }: { create: StoredAlias }) => {
        store.aliases = [
          ...store.aliases.filter(
            (alias) =>
              !(
                alias.teamId === create.teamId &&
                alias.normalizedName === create.normalizedName
              )
          ),
          create,
        ];
      },
    },
    externalLoad: {
      count: async ({
        where,
      }: {
        where: { teamSessionId: string; provider: string; split: string };
      }) => matching(where).filter((load) => load.split === where.split).length,
      deleteMany: async ({
        where,
      }: {
        where: { teamSessionId: string; provider: string };
      }) => {
        const removed = new Set(matching(where));
        store.loads = store.loads.filter((load) => !removed.has(load));
      },
      createMany: async ({ data }: { data: StoredLoad[] }) => {
        store.loads = [...store.loads, ...data];
      },
    },
    $queryRaw: async (
      _query: TemplateStringsArray,
      sessionId: string,
      teamId: string
    ) => {
      const session = store.sessions.get(sessionId);
      return session?.teamId === teamId && session.status !== "CANCELLED"
        ? [{ id: sessionId }]
        : [];
    },
    $transaction: <T>(work: (tx: unknown) => Promise<T>) => work(database),
  };
  return { database };
});

import { importCatapult, previewCatapult } from "./actions/catapult-actions";

const training: StoredSession = {
  teamId: "team-1",
  title: "MD-1",
  startsAt: new Date(2026, 11, 28, 18, 0),
  status: "SCHEDULED",
  type: "TRAINING",
  sharedMinutes: null,
  appliesToAllPlayers: true,
  playerLinks: [],
  attendance: [],
  lineup: null,
};

const luma = { csvName: "Luma Fable", playerId: "luma", minutesPlayed: 64 };
const tavi = { csvName: "Tavi Quartz", playerId: "tavi", minutesPlayed: 80 };

function send(players: (typeof luma)[], csv = catapultCsv) {
  return importCatapult({ sessionId: "session-1", csv, players });
}

function stored() {
  return store.loads
    .map(({ playerId, split, minutesPlayed, distanceM }) => ({
      playerId,
      split,
      minutesPlayed,
      distanceM,
    }))
    .sort((a, b) =>
      `${a.playerId} ${a.split}`.localeCompare(`${b.playerId} ${b.split}`)
    );
}

async function preview() {
  const result = await previewCatapult({
    sessionId: "session-1",
    csv: catapultCsv,
  });
  if (!result.success) {
    throw new Error(result.error);
  }
  return result.preview;
}

beforeEach(() => {
  vi.restoreAllMocks();
  store.revalidatePath.mockReset();
  store.teamId = "team-1";
  store.sessions.clear();
  store.sessions.set("session-1", training);
  store.players = [
    { id: "luma", teamId: "team-1", name: "Luma Fable" },
    { id: "tavi", teamId: "team-1", name: "Tavi Quartz" },
  ];
  store.loads = [];
  store.aliases = [];
});

describe("previewCatapult", () => {
  it("describes the file and the session and stores nothing", async () => {
    const result = await preview();

    expect(result.csv).toEqual({
      title: "Fable XI v Quartz XI",
      date: "2023-03-15",
    });
    expect(result.session).toEqual({
      title: "MD-1",
      type: "TRAINING",
      date: "2026-12-28",
    });
    expect(result.replacedPlayers).toBe(0);
    expect(result.assumedMinutes).toBe(80);
    expect(result.players).toHaveLength(12);
    expect(result.players[0]).toMatchObject({
      csvName: "Luma Fable",
      status: "suggested",
      suggestedPlayerId: "luma",
    });
    expect(result.players[0].splits.map((split) => split.split)).toEqual([
      "all",
      "1st.half",
      "2nd.half",
    ]);
    expect(store.loads).toEqual([]);
    expect(store.aliases).toEqual([]);
  });

  it.each([
    ["recorded minutes", {}, { status: "PRESENT", minutesPlayed: 45 }, 45],
    ["zero minutes", {}, { status: "PRESENT", minutesPlayed: 0 }, null],
    ["an absence", {}, { status: "ABSENT", minutesPlayed: null }, null],
    [
      "an excused absence",
      {},
      { status: "EXCUSED", minutesPlayed: null },
      null,
    ],
    ["a late arrival", {}, { status: "LATE", minutesPlayed: null }, 80],
    ["team minutes", { sharedMinutes: 70 }, null, 70],
    ["a player off the session", { appliesToAllPlayers: false }, null, null],
    [
      "a linked player",
      { appliesToAllPlayers: false, playerLinks: [{ playerId: "luma" }] },
      null,
      80,
    ],
    ["a match without lineup", { type: "MATCH" }, null, 95],
    [
      "a match with lineup",
      { type: "MATCH", lineup: { id: "l1" } },
      null,
      null,
    ],
  ])("proposes minutes for %s", async (_case, patch, attendance, expected) => {
    store.sessions.set("session-1", {
      ...training,
      ...patch,
      attendance: attendance ? [{ playerId: "luma", ...attendance }] : [],
    });

    expect((await preview()).roster[0]).toEqual({
      id: "luma",
      name: "Luma Fable",
      minutesPlayed: expected,
    });
  });

  it("refuses another team's session", async () => {
    store.teamId = "team-2";

    expect(
      await previewCatapult({ sessionId: "session-1", csv: catapultCsv })
    ).toEqual({ success: false, error: "Sesión no encontrada." });
  });
});

describe("importCatapult", () => {
  it("stores the whole recording and both halves with the chosen minutes", async () => {
    expect(await send([luma])).toEqual({ success: true });

    expect(stored()).toEqual([
      {
        playerId: "luma",
        split: "1st.half",
        minutesPlayed: 64,
        distanceM: 5234.5,
      },
      {
        playerId: "luma",
        split: "2nd.half",
        minutesPlayed: 64,
        distanceM: 4888.9,
      },
      {
        playerId: "luma",
        split: "all",
        minutesPlayed: 64,
        distanceM: 10_123.4,
      },
    ]);
    expect(store.aliases).toEqual([
      {
        teamId: "team-1",
        provider: "catapult",
        normalizedName: "LUMA FABLE",
        playerId: "luma",
      },
    ]);
    expect(store.revalidatePath).toHaveBeenCalledWith("/sessions", "layout");
  });

  it("replaces the previous import of the session", async () => {
    await send([luma]);
    await send(
      [{ ...luma, minutesPlayed: 55 }],
      catapultCsv.replace("10.1234", "6.7")
    );

    expect(stored()).toHaveLength(3);
    expect(stored()[2]).toEqual({
      playerId: "luma",
      split: "all",
      minutesPlayed: 55,
      distanceM: 6700,
    });
    expect((await preview()).replacedPlayers).toBe(1);
  });

  it("leaves out a player omitted from the list despite a saved alias", async () => {
    await send([luma, tavi]);
    expect((await preview()).players[0].status).toBe("confirmed");

    await send([tavi]);

    expect(new Set(stored().map((load) => load.playerId))).toEqual(
      new Set(["tavi"])
    );
  });

  it("saves no alias for two names that normalize the same", async () => {
    const csv = catapultCsv.replaceAll("Tavi Quartz", "Lúma Fable");

    await send([luma, { ...tavi, csvName: "Lúma Fable" }], csv);

    expect(stored()).toHaveLength(6);
    expect(store.aliases).toEqual([]);
  });

  it("rejects a file that is not a Catapult export and stores nothing", async () => {
    vi.spyOn(console, "error").mockReturnValue(undefined);
    const invalid = {
      success: false,
      error:
        "Este archivo no es un CSV de Catapult válido. Exporta la sesión desde Catapult y elige ese archivo.",
    };

    expect(await send([luma], "name,distance\nLuma,10")).toEqual(invalid);
    expect(await previewCatapult({ sessionId: "session-1", csv: "" })).toEqual(
      invalid
    );
    expect(store.loads).toEqual([]);
    expect(store.aliases).toEqual([]);
  });

  it.each([
    ["another team's session", "team-2", [luma]],
    [
      "a player outside the roster",
      "team-1",
      [{ ...luma, playerId: "intruder" }],
    ],
    ["an empty list", "team-1", []],
  ])("refuses %s and stores nothing", async (_case, teamId, players) => {
    vi.spyOn(console, "error").mockReturnValue(undefined);
    store.teamId = teamId;

    expect(await send(players)).toEqual({
      success: false,
      error: "No se pudo importar la carga externa. Vuelve a intentarlo.",
    });
    expect(store.loads).toEqual([]);
    expect(store.aliases).toEqual([]);
  });

  it.each([0, 1.5, 301])("refuses %s minutes", async (minutesPlayed) => {
    expect(await send([{ ...luma, minutesPlayed }])).toEqual({
      success: false,
      error: "Datos no válidos",
    });
    expect(store.loads).toEqual([]);
  });
});
