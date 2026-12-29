import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAutomatedReminderDue } from "../../../packages/push-notifications/anti-nag";
import { GET } from "../app/api/cron/reminders/route";
import vercel from "../vercel.json";

const db = vi.hoisted(() => ({
  teamSession: { findMany: vi.fn() },
  injury: { findMany: vi.fn() },
  player: { findUnique: vi.fn(), findMany: vi.fn() },
  pushDispatch: { createManyAndReturn: vi.fn(), deleteMany: vi.fn() },
  pushSubscription: { findMany: vi.fn() },
}));
const send = vi.hoisted(() => vi.fn());

vi.mock(
  "../../../packages/push-notifications/node_modules/server-only",
  () => ({})
);
vi.mock("@repo/database", () => ({ database: db }));
vi.mock("@repo/push-notifications", async () => ({
  ...(await import("../../../packages/push-notifications/anti-nag")),
  ...(await import("../../../packages/push-notifications/vapid")),
  sendPush: send,
}));

const vapidEnv = {
  VAPID_PUBLIC_KEY: "B".repeat(87),
  VAPID_PRIVATE_KEY: "k".repeat(43),
  VAPID_SUBJECT: "push@loadzone.test",
};
const phone = {
  id: "device",
  endpoint: "https://push.example/device",
  p256dh: "B".repeat(87),
  auth: "a".repeat(22),
  createdAt: new Date("2026-01-01T00:00:00Z"),
};
const delivered = { sent: 1, failed: 0, uncertain: 0, expired: 0 };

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
  formAssignments: [] as { fillMoment: string }[],
  team: {
    timezone: "America/Los_Angeles",
    checkInQuestionnaire: null,
    players: [{ id: "ready" }],
  },
  playerLinks: [],
};

const player = {
  id: "ready",
  isArchived: false,
  dateOfBirth: null,
  ageBandOverride: null,
  reminderConsentState: "OPTED_IN",
  team: {
    timezone: session.team.timezone,
    ageBandPolicy: null,
    reminderConsentPolicy: null,
    club: { ageBandPolicy: null },
  },
  subscriptions: [phone],
  excusedAbsences: [] as { date: Date }[],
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

function withToken<T extends { id: string }>(row: T) {
  return { ...row, token: `token-${row.id}` };
}

function recipients() {
  return send.mock.calls.map(([input]) => input.message.url.split("?")[0]);
}

function setPlayers(players: (typeof player)[]) {
  function project(
    row: typeof player,
    select: {
      entries: { where: { date: Date } };
      excusedAbsences: { where: { date: Date } };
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
      ...withToken(row),
      excusedAbsences: row.excusedAbsences.filter(
        (absence) => +absence.date === +select.excusedAbsences.where.date
      ),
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
  db.pushSubscription.findMany.mockImplementation(
    ({ where }) =>
      players.find(
        (row) =>
          row.id === where.playerId &&
          row.reminderConsentState === where.player.reminderConsentState
      )?.subscriptions ?? []
  );
  db.player.findMany.mockImplementation(({ where, select }) =>
    players
      .filter(
        (row) =>
          where.id.in.includes(row.id) && row.isArchived === where.isArchived
      )
      .map((row) => project(row, select))
  );
}

async function run(authorization = "Bearer test-secret") {
  const response = await GET(
    new Request("http://localhost/api/cron/reminders", {
      headers: { authorization },
    })
  );
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CRON_SECRET", "test-secret");
  for (const [name, value] of Object.entries(vapidEnv)) {
    vi.stubEnv(name, value);
  }
  vi.useFakeTimers({ now, toFake: ["Date"] });
  db.injury.findMany.mockResolvedValue([]);
  db.pushDispatch.createManyAndReturn.mockResolvedValue([{ id: "claim" }]);
  send.mockResolvedValue(delivered);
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
  send.mockResolvedValueOnce({
    sent: 0,
    failed: 0,
    uncertain: 1,
    expired: 0,
  });

  expect(await run()).toMatchInlineSnapshot(`
    {
      "body": {
        "expired": 0,
        "failed": 0,
        "processedSessions": 1,
        "sent": 1,
        "success": true,
        "uncertain": 1,
      },
      "status": 200,
    }
  `);
  const sent = (title: string, body: string) => [
    {
      vapid: {
        publicKey: vapidEnv.VAPID_PUBLIC_KEY,
        privateKey: vapidEnv.VAPID_PRIVATE_KEY,
        subject: "mailto:push@loadzone.test",
      },
      subscriptions: [phone],
      message: {
        title,
        body,
        url: "/token-ready?date=2026-03-05",
        ttlSeconds: 39_300,
      },
    },
  ];
  expect(send.mock.calls).toEqual([
    sent(
      "Tu check-in previo",
      "Cuando puedas, completa el check-in previo de «Practice»."
    ),
    sent(
      "Tu check-in posterior",
      "Cuando puedas, completa el registro posterior de «Practice»."
    ),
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
    body: {
      success: true,
      processedSessions: 3,
      sent: 0,
      failed: 0,
      uncertain: 0,
      expired: 0,
    },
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
        failed: 0,
        uncertain: 0,
        expired: 0,
      },
    });
    expect(recipients()).toEqual([
      ...players.map(({ id }) => `/token-${id}`),
      ...players.map(({ id }) => `/token-${id}`),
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

describe("Madrid session times on a UTC server, wrong until JES-224", () => {
  it.each([
    {
      typed: "2026-07-06 18:00",
      startsAt: "2026-07-06T18:00:00.000Z",
      sentAt: "2026-07-06T16:00:00.000Z",
      typedDay: "2026-07-06",
      dayAfter: "2026-07-07",
      reminded: "filled-day-after",
    },
    {
      typed: "2026-07-06 22:30",
      startsAt: "2026-07-06T22:30:00.000Z",
      sentAt: "2026-07-07T06:00:00.000Z",
      typedDay: "2026-07-06",
      dayAfter: "2026-07-07",
      reminded: "filled-typed-day",
    },
    {
      typed: "2026-12-07 18:00",
      startsAt: "2026-12-07T18:00:00.000Z",
      sentAt: "2026-12-07T16:00:00.000Z",
      typedDay: "2026-12-07",
      dayAfter: "2026-12-08",
      reminded: "filled-day-after",
    },
    {
      typed: "2026-12-07 22:30",
      startsAt: "2026-12-07T22:30:00.000Z",
      sentAt: "2026-12-07T20:30:00.000Z",
      typedDay: "2026-12-07",
      dayAfter: "2026-12-08",
      reminded: "filled-day-after",
    },
    {
      typed: "2026-03-29 18:00",
      startsAt: "2026-03-29T18:00:00.000Z",
      sentAt: "2026-03-29T16:00:00.000Z",
      typedDay: "2026-03-29",
      dayAfter: "2026-03-30",
      reminded: "filled-day-after",
    },
    {
      typed: "2026-03-29 22:30",
      startsAt: "2026-03-29T22:30:00.000Z",
      sentAt: "2026-03-30T06:00:00.000Z",
      typedDay: "2026-03-29",
      dayAfter: "2026-03-30",
      reminded: "filled-typed-day",
    },
    {
      typed: "2026-10-25 18:00",
      startsAt: "2026-10-25T18:00:00.000Z",
      sentAt: "2026-10-25T16:00:00.000Z",
      typedDay: "2026-10-25",
      dayAfter: "2026-10-26",
      reminded: "filled-day-after",
    },
    {
      typed: "2026-10-25 22:30",
      startsAt: "2026-10-25T22:30:00.000Z",
      sentAt: "2026-10-25T20:30:00.000Z",
      typedDay: "2026-10-25",
      dayAfter: "2026-10-26",
      reminded: "filled-day-after",
    },
  ])("sends the two-hour reminder for $typed at $sentAt to $reminded", async ({
    startsAt,
    sentAt,
    typedDay,
    dayAfter,
    reminded,
  }) => {
    vi.stubEnv("TZ", "UTC");
    const players = [
      { id: "filled-typed-day", day: typedDay },
      { id: "filled-day-after", day: dayAfter },
    ].map(({ id, day }) => ({
      ...player,
      id,
      entries: [{ date: new Date(day), preFilledAt: now, postFilledAt: null }],
    }));
    setPlayers(players);
    db.teamSession.findMany.mockResolvedValue([
      {
        ...session,
        startsAt: new Date(startsAt),
        timezone: "Europe/Madrid",
        preReminderMinutes: 120,
        postReminderMinutes: null,
        team: {
          timezone: "Europe/Madrid",
          checkInQuestionnaire: null,
          players,
        },
      },
    ]);

    vi.setSystemTime(Date.parse(sentAt) - 1);
    await run();
    expect(send.mock.calls).toEqual([]);

    vi.setSystemTime(sentAt);
    await run();
    expect(recipients()).toEqual([`/token-${reminded}`]);
  });
});

describe("disabled or unauthorized runs", () => {
  function databaseCalls() {
    return Object.values(db).flatMap((model) =>
      Object.values(model).flatMap((operation) => operation.mock.calls)
    );
  }

  it("is disabled without a cron secret, even for Bearer undefined", async () => {
    vi.stubEnv("CRON_SECRET", undefined);
    expect(await run("Bearer undefined")).toEqual({
      status: 200,
      body: { status: "disabled" },
    });
    expect(databaseCalls()).toEqual([]);
  });

  it("is disabled without VAPID keys", async () => {
    for (const name of Object.keys(vapidEnv)) {
      vi.stubEnv(name, undefined);
    }
    expect(await run()).toEqual({ status: 200, body: { status: "disabled" } });
    expect(databaseCalls()).toEqual([]);
  });

  it("rejects a wrong secret before looking at VAPID", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", undefined);
    expect(await run("Bearer wrong")).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
    expect(databaseCalls()).toEqual([]);
  });
});

describe("the hourly schedule", () => {
  const hour = 60 * 60 * 1000;

  it.each([
    "Europe/Madrid",
    "Atlantic/Canary",
    "America/Mexico_City",
  ])("reaches every reminder time in %s, however late in its hour each run starts", (timeZone) => {
    const hours = vercel.crons.map(({ schedule }) =>
      Number(schedule.split(" ")[1])
    );
    const missed: string[] = [];
    for (const day of ["2026-01-14", "2026-07-15"]) {
      const midnight = Date.parse(`${day}T00:00:00Z`);
      for (const minute of [0, 59]) {
        const runs = [0, 1, 2].flatMap((offset) =>
          hours.map(
            (each) =>
              new Date(midnight + (offset * 24 + each) * hour + minute * 60_000)
          )
        );
        for (let quarter = 0; quarter < 96; quarter += 1) {
          const configuredTarget = new Date(midnight + (quarter * hour) / 4);
          if (
            !runs.some(
              (at) =>
                at >= configuredTarget &&
                isAutomatedReminderDue({ configuredTarget, now: at, timeZone })
            )
          ) {
            missed.push(`${configuredTarget.toISOString()} at :${minute}`);
          }
        }
      }
    }
    expect(missed).toEqual([]);
  });
});

describe("who and what gets reminded", () => {
  it("skips a player whose consent changed after the batch was read", async () => {
    setPlayers([player]);
    db.teamSession.findMany.mockResolvedValue([session]);
    db.pushSubscription.findMany.mockResolvedValue([]);

    expect(await run()).toMatchObject({ body: { sent: 0 } });

    expect(db.pushSubscription.findMany.mock.calls[0]?.[0].where).toEqual({
      playerId: "ready",
      player: { isArchived: false, reminderConsentState: "OPTED_IN" },
    });
    expect(db.pushDispatch.createManyAndReturn).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("stops at quiet hours when a long run reaches them", async () => {
    const players = ["first", "second"].map((id) => ({ ...player, id }));
    setPlayers(players);
    db.teamSession.findMany.mockResolvedValue([
      {
        ...session,
        postReminderMinutes: null,
        team: { ...session.team, players },
      },
    ]);
    vi.setSystemTime(new Date("2026-03-05T12:59:50Z"));
    send.mockImplementation(() => {
      vi.setSystemTime(new Date("2026-03-05T13:00:05Z"));
      return Promise.resolve(delivered);
    });

    expect(await run()).toMatchObject({ body: { sent: 1 } });
    expect(send.mock.calls[0]?.[0].message.ttlSeconds).toBe(10);
  });

  it("reads only sessions that can still owe a reminder", async () => {
    db.teamSession.findMany.mockResolvedValue([]);
    await run();
    expect(db.teamSession.findMany.mock.calls[0]?.[0].where).toEqual({
      status: "SCHEDULED",
      startsAt: { lte: new Date("2026-03-06T02:05:00Z") },
      endsAt: { gte: new Date("2026-03-03T00:05:00Z") },
    });
  });

  it.each([
    {
      source: "the session's own forms",
      change: { formAssignments: [{ fillMoment: "POST_SESSION" }] },
      items: null,
      titles: ["Tu check-in posterior"],
    },
    {
      source: "the live questionnaire",
      change: {},
      items: [{ form: "PRE" }],
      titles: ["Tu check-in previo"],
    },
  ])("skips kinds not owed by $source", async ({ change, items, titles }) => {
    setPlayers([player]);
    db.teamSession.findMany.mockResolvedValue([
      {
        ...session,
        ...change,
        team: {
          ...session.team,
          checkInQuestionnaire: items && { liveVersion: { items } },
        },
      },
    ]);
    await run();
    expect(send.mock.calls.map(([input]) => input.message.title)).toEqual(
      titles
    );
  });

  it("skips excused, archived and opted-out players", async () => {
    const players = [
      {
        ...player,
        id: "excused",
        excusedAbsences: [{ date: new Date("2026-03-04") }],
      },
      {
        ...player,
        id: "excused-another-day",
        excusedAbsences: [{ date: new Date("2026-03-05") }],
      },
      { ...player, id: "archived", isArchived: true },
      { ...player, id: "opted-out", reminderConsentState: "OPTED_OUT" },
    ];
    setPlayers(players);
    db.teamSession.findMany.mockResolvedValue([
      {
        ...session,
        postReminderMinutes: null,
        appliesToAllPlayers: false,
        playerLinks: players.map(({ id }) => ({ playerId: id })),
      },
    ]);
    await run();
    expect(recipients()).toEqual(["/token-excused-another-day"]);
  });

  it("releases the claim when every device had expired", async () => {
    setPlayers([player]);
    db.teamSession.findMany.mockResolvedValue([
      { ...session, postReminderMinutes: null },
    ]);
    send.mockResolvedValue({ sent: 0, failed: 0, uncertain: 0, expired: 1 });
    expect(await run()).toMatchObject({ body: { sent: 0, expired: 1 } });
    expect(db.pushDispatch.deleteMany.mock.calls).toEqual([
      [{ where: { id: "claim" } }],
    ]);
  });
});
