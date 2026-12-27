import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "../app/cron/reminders/route";

const db = vi.hoisted(() => ({
  teamSession: { findMany: vi.fn() },
  injury: { findMany: vi.fn() },
  player: { findUnique: vi.fn(), findMany: vi.fn() },
  pushDispatch: { createManyAndReturn: vi.fn(), deleteMany: vi.fn() },
}));
const send = vi.hoisted(() => vi.fn());

vi.mock("@repo/database", () => ({ database: db }));
vi.mock("@repo/push-notifications", async () => ({
  ...(await import("../../../packages/push-notifications/anti-nag")),
  sendPushToPlayer: send,
}));

const now = new Date("2026-03-05T02:05:00Z");
const session = {
  id: "session",
  title: "Practice",
  startsAt: new Date("2026-03-05T00:00:00Z"),
  endsAt: new Date("2026-03-05T01:00:00Z"),
  timezone: "Asia/Tokyo",
  appliesToAllPlayers: true,
  preReminderMinutes: 0,
  postReminderMinutes: 0,
  team: { timezone: "America/Los_Angeles", players: [{ id: "ready" }] },
  playerLinks: [],
};

const player = {
  id: "ready",
  dateOfBirth: null,
  ageBandOverride: null,
  reminderConsentState: "OPTED_IN",
  team: {
    timezone: session.team.timezone,
    ageBandPolicy: null,
    reminderConsentPolicy: null,
    club: { ageBandPolicy: null },
  },
  subscriptions: [{ id: "device" }],
  entries: [] as {
    date: Date;
    preFilledAt: Date | null;
    postFilledAt: Date | null;
  }[],
  pushDispatches: [] as {
    id: string;
    teamSessionId: string;
    kind: string;
    origin: string;
  }[],
};

function setPlayers(players: (typeof player)[]) {
  function project(
    row: typeof player,
    select: {
      entries: { where: { date: Date } };
      pushDispatches: {
        where: {
          teamSessionId: string;
          origin: string;
          kind: string | { in: string[] };
        };
      };
    }
  ) {
    const { where } = select.pushDispatches;
    return {
      ...row,
      entries: row.entries.filter(
        (entry) => +entry.date === +select.entries.where.date
      ),
      pushDispatches: row.pushDispatches.filter(
        (dispatch) =>
          dispatch.teamSessionId === where.teamSessionId &&
          dispatch.origin === where.origin &&
          (typeof where.kind === "string"
            ? dispatch.kind === where.kind
            : where.kind.in.includes(dispatch.kind))
      ),
    };
  }
  db.player.findUnique.mockImplementation(({ where, select }) => {
    const row = players.find(({ id }) => id === where.id);
    return row && project(row, select);
  });
  db.player.findMany.mockImplementation(({ where, select }) =>
    players
      .filter(({ id }) => where.id.in.includes(id))
      .map((row) => project(row, select))
  );
}

async function run() {
  const response = await GET(
    new Request("http://localhost/cron/reminders", {
      headers: { authorization: "Bearer test-secret" },
    })
  );
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CRON_SECRET", "test-secret");
  vi.useFakeTimers({ now, toFake: ["Date"] });
  db.injury.findMany.mockResolvedValue([]);
  db.pushDispatch.createManyAndReturn.mockResolvedValue([{ id: "claim" }]);
  send.mockResolvedValue({ sent: 1, failed: 0, uncertain: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("preserves reminder order, session-day completion and team-day injury exemptions", async () => {
  const ready = {
    ...player,
    entries: [
      {
        date: new Date("2026-03-04"),
        preFilledAt: now,
        postFilledAt: now,
      },
    ],
    pushDispatches: [
      {
        id: "other-session",
        teamSessionId: "other",
        kind: "PRE_SESSION",
        origin: "AUTOMATED",
      },
      {
        id: "staff",
        teamSessionId: "session",
        kind: "POST_SESSION",
        origin: "STAFF_RE_NUDGE",
      },
    ],
  };
  const partial = {
    ...player,
    id: "partial",
    entries: [
      {
        date: new Date("2026-03-05"),
        preFilledAt: now,
        postFilledAt: null,
      },
    ],
    pushDispatches: [
      {
        id: "claimed",
        teamSessionId: "session",
        kind: "POST_SESSION",
        origin: "AUTOMATED",
      },
    ],
  };
  const injured = { ...player, id: "injured" };
  const noDevice = { ...player, id: "no-device", subscriptions: [] };
  const players = [ready, partial, injured, noDevice];
  setPlayers([...players].reverse());
  db.teamSession.findMany.mockResolvedValue([
    {
      ...session,
      appliesToAllPlayers: false,
      team: { ...session.team, players: [{ id: "unlinked" }] },
      playerLinks: players.map(({ id }) => ({ playerId: id })),
    },
  ]);
  db.injury.findMany.mockImplementation(({ where }) =>
    [
      {
        playerId: "injured",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-03-04"),
        deletedAt: null,
      },
      {
        playerId: "ready",
        startDate: new Date("2026-03-05"),
        endDate: null,
        deletedAt: null,
      },
      {
        playerId: "ready",
        startDate: new Date("2026-03-01"),
        endDate: new Date("2026-03-03"),
        deletedAt: null,
      },
      {
        playerId: "ready",
        startDate: new Date("2026-03-01"),
        endDate: null,
        deletedAt: now,
      },
    ].filter(
      (injury) =>
        where.playerId.in.includes(injury.playerId) &&
        injury.deletedAt === where.deletedAt &&
        (!where.startDate || injury.startDate <= where.startDate.lte) &&
        (!(where.OR && injury.endDate) ||
          injury.endDate >= where.OR[1].endDate.gte)
    )
  );
  send.mockResolvedValueOnce({ sent: 0, failed: 0, uncertain: 1 });

  expect(await run()).toMatchInlineSnapshot(`
    {
      "body": {
        "processedSessions": 1,
        "sent": 1,
        "success": true,
        "uncertain": 1,
      },
      "status": 200,
    }
  `);
  expect(send.mock.calls).toEqual([
    [
      "ready",
      {
        title: "Tu check-in previo",
        body: "Cuando puedas, completa el check-in previo de «Practice».",
        url: "/",
      },
    ],
    [
      "ready",
      {
        title: "Tu check-in posterior",
        body: "Cuando puedas, completa el registro posterior de «Practice».",
        url: "/",
      },
    ],
  ]);
  expect(
    db.pushDispatch.createManyAndReturn.mock.calls.map(([args]) => args.data)
  ).toEqual([
    {
      teamSessionId: "session",
      playerId: "ready",
      kind: "PRE_SESSION",
      origin: "AUTOMATED",
    },
    {
      teamSessionId: "session",
      playerId: "ready",
      kind: "POST_SESSION",
      origin: "AUTOMATED",
    },
  ]);
  expect(db.pushDispatch.deleteMany).not.toHaveBeenCalled();
});

it("does no injury or eligibility reads for upcoming, disabled or empty sessions", async () => {
  db.teamSession.findMany.mockResolvedValue([
    {
      ...session,
      startsAt: new Date("2026-03-06T00:00:00Z"),
      endsAt: new Date("2026-03-06T01:00:00Z"),
    },
    { ...session, preReminderMinutes: null, postReminderMinutes: null },
    { ...session, team: { ...session.team, players: [] } },
  ]);

  expect(await run()).toEqual({
    status: 200,
    body: { success: true, processedSessions: 3, sent: 0, uncertain: 0 },
  });
  expect(db.injury.findMany).toHaveBeenCalledTimes(0);
  expect(db.player.findUnique).toHaveBeenCalledTimes(0);
  expect(db.player.findMany).toHaveBeenCalledTimes(0);
  expect(send).toHaveBeenCalledTimes(0);
});

it("uses a fixed read budget for 1 or 20 players and opens a second batch at 101", async () => {
  const counts: { sessions: number; injury: number; eligibility: number }[] =
    [];
  for (const size of [1, 20, 101]) {
    vi.clearAllMocks();
    const players = Array.from({ length: size }, (_, i) => ({
      ...player,
      id: `player-${i}`,
    }));
    setPlayers(players);
    db.teamSession.findMany.mockResolvedValue([
      { ...session, team: { ...session.team, players } },
    ]);
    expect(await run()).toEqual({
      status: 200,
      body: {
        success: true,
        processedSessions: 1,
        sent: size * 2,
        uncertain: 0,
      },
    });
    expect(send.mock.calls.map(([id]) => id)).toEqual([
      ...players.map(({ id }) => id),
      ...players.map(({ id }) => id),
    ]);
    counts.push({
      sessions: db.teamSession.findMany.mock.calls.length,
      injury: db.injury.findMany.mock.calls.length,
      eligibility:
        db.player.findUnique.mock.calls.length +
        db.player.findMany.mock.calls.length,
    });
  }
  expect(counts).toEqual([
    { sessions: 1, injury: 1, eligibility: 1 },
    { sessions: 1, injury: 1, eligibility: 1 },
    { sessions: 1, injury: 2, eligibility: 2 },
  ]);
});
