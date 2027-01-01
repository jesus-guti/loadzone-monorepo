import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { parseCatapultCsv } from "@repo/football-data/catapult";
import {
  afterAll,
  beforeAll,
  onTestFinished as cleanup,
  expect,
  it,
  vi,
} from "vitest";
import { GET as remind } from "../../../apps/player/app/api/cron/reminders/route";
import { catapultCsv } from "../../football-data/__tests__/catapult-fixture";
import {
  registerPushDevice,
  removePushDevice,
} from "../../push-notifications/devices";
import { changePlayerInjuries } from "../change-player-injuries";
import { ensureLiveQuestionnaireVersion } from "../check-in-questionnaire-store";
import { previewCatapultImport, replaceCatapultImport } from "../external-load";
import { type Prisma, PrismaClient } from "../generated/client";
import { playerHasActiveInjury } from "../injury-status";
import { googlePlayerToken, linkPlayerGoogle } from "../player-google";
import { recomputeAndPersistPlayerStreak } from "../recompute-player-streak";
import {
  acceptStaffInvitation,
  changeMembershipRole,
  completePasswordReset,
  createClubWithFirstCoordinator,
  issueStaffInvitation,
  requestPasswordReset,
  transferMembership,
} from "../staff-identity";

const testDatabase = /^\/loadzone_test(?:_[a-z0-9_]+)?$/;
function fixture() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable migrated local PostgreSQL database"
    );
  }
  const url = new URL(raw);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    !testDatabase.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "TEST_DATABASE_URL must point to 127.0.0.1/loadzone_test or loadzone_test_<id> without options"
    );
  }
  for (const other of [
    process.env.DATABASE_URL,
    process.env.DIRECT_DATABASE_URL,
  ]) {
    if (other && new URL(other).pathname === url.pathname) {
      throw new Error("Use a separate test database");
    }
  }
  return new PrismaClient({
    adapter: new PrismaPg({
      host: url.hostname,
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
    }),
  });
}
const db = fixture();
beforeAll(async () => {
  const migrations = readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const applied = await db.$queryRaw<
    { migration_name: string }[]
  >`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const names = applied.map((row) => row.migration_name).sort();
  if (!names.length || names.join() !== migrations.sort().join()) {
    throw new Error(
      "Apply the repository migrations to the test database first"
    );
  }
  if (await db.club.count()) {
    throw new Error("Expected an empty disposable database");
  }
});
afterAll(() => db.$disconnect());

it("normalizes legacy staff session times once using the team's timezone", async () => {
  const conversion = readFileSync(
    "prisma/migrations/20261229140000_normalize_staff_session_times/migration.sql",
    "utf8"
  );
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    const staffClub = await tx.club.create({
      data: { slug: id, name: "Staff club" },
    });
    const demoClub = await tx.club.create({
      data: { slug: "loadzone-demo", name: "Loadzone Demo" },
    });
    const user = await tx.user.create({
      data: { email: `${id}@example.test` },
    });

    async function sessionFixture(clubId: string) {
      const team = await tx.team.create({
        data: { clubId, name: "First team", timezone: "Europe/Madrid" },
      });
      const staff = await tx.membership.create({
        data: { clubId, userId: user.id, role: "STAFF" },
      });
      return {
        clubId,
        teamId: team.id,
        createdByMembershipId: staff.id,
        title: "Training",
        type: "TRAINING" as const,
        timezone: "UTC",
      };
    }

    const staff = await sessionFixture(staffClub.id);
    const demo = await sessionFixture(demoClub.id);
    const dates = (day: string, startHour: string, endHour: string) => ({
      startsAt: new Date(`${day}T${startHour}:00:00Z`),
      endsAt: new Date(`${day}T${endHour}:00:00Z`),
    });
    async function saveSession(data: Prisma.TeamSessionUncheckedCreateInput) {
      const row = await tx.teamSession.create({ data, select: { id: true } });
      return row.id;
    }

    const winter = await saveSession({
      ...staff,
      ...dates("2026-01-15", "18", "20"),
      timeNormalizedAt: null,
    });
    const summer = await saveSession({
      ...staff,
      ...dates("2026-07-15", "18", "20"),
      timeNormalizedAt: null,
    });
    const demoSession = await saveSession({
      ...demo,
      ...dates("2026-07-15", "16", "18"),
      timeNormalizedAt: null,
    });

    const expectTimes = async (
      sessionId: string,
      expected: ReturnType<typeof dates>
    ) => {
      const row = await tx.teamSession.findUniqueOrThrow({
        where: { id: sessionId },
        select: { startsAt: true, endsAt: true },
      });
      expect(row).toEqual(expected);
    };

    await tx.$executeRawUnsafe(conversion);
    await expectTimes(winter, dates("2026-01-15", "17", "19"));
    await expectTimes(summer, dates("2026-07-15", "16", "18"));
    await expectTimes(demoSession, dates("2026-07-15", "16", "18"));

    const newlySaved = await saveSession({
      ...staff,
      ...dates("2026-07-16", "16", "18"),
    });
    await tx.$executeRawUnsafe(conversion);
    await expectTimes(newlySaved, dates("2026-07-16", "16", "18"));
    await expectTimes(winter, dates("2026-01-15", "17", "19"));
    await expectTimes(summer, dates("2026-07-15", "16", "18"));
    await expectTimes(demoSession, dates("2026-07-15", "16", "18"));

    await tx.club.deleteMany({
      where: { id: { in: [staffClub.id, demoClub.id] } },
    });
    await tx.user.delete({ where: { id: user.id } });
  });
});

it("rolls back the first club insert when the second violates uniqueness", async ({
  onTestFinished,
}) => {
  const slug = randomUUID();
  onTestFinished(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  const data = { slug, name: "Rollback" };
  await expect(
    db.$transaction(async (tx) => {
      await tx.club.create({ data });
      await tx.club.create({ data });
    })
  ).rejects.toMatchObject({ code: "P2002" });
  expect(await db.club.count({ where: { slug } })).toBe(0);
});

it("allows only one concurrent writer to claim a pending club", async ({
  onTestFinished,
}) => {
  const slug = randomUUID();
  onTestFinished(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  await db.club.create({ data: { slug, name: "Pending" } });
  let ready = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const claim = (name: string) =>
    db.$transaction(async (tx) => {
      const club = await tx.club.findUniqueOrThrow({ where: { slug } });
      expect(club.name).toBe("Pending");
      ready += 1;
      if (ready === 2) {
        release();
      }
      await barrier;
      const { count } = await tx.club.updateMany({
        where: { slug, name: "Pending" },
        data: { name },
      });
      return count ? name : null;
    });
  const results = await Promise.all([claim("First"), claim("Second")]);
  const saved = await db.club.findUniqueOrThrow({ where: { slug } });
  expect(results.filter(Boolean)).toEqual([saved.name]);
});

async function transferFixture() {
  const origin = randomUUID();
  const destination = randomUUID();
  const clubIds = [origin, destination];
  const users = [randomUUID(), randomUUID()];
  cleanup(async () => {
    await db.membership.deleteMany({ where: { clubId: { in: clubIds } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.club.deleteMany({ where: { id: { in: clubIds } } });
  });
  await db.club.createMany({
    data: clubIds.map((id) => ({ id, slug: id, name: id })),
  });
  await db.user.createMany({
    data: users.map((id) => ({ id, email: `${id}@example.test` })),
  });
  const moves = await Promise.all(
    users.map(async (userId) => {
      const source = await db.membership.create({
        data: {
          clubId: origin,
          userId,
          role: "COORDINATOR",
          hasAllTeams: true,
        },
      });
      return {
        actor: { kind: "platform" },
        membershipId: source.id,
        destinationClubId: destination,
        role: "STAFF",
      } as const;
    })
  );
  return { origin, destination, moves };
}

it("rolls back the destination insert and source delete if transfer fails", async () => {
  const { origin, destination, moves } = await transferFixture();
  const failing = db.$extends({
    query: {
      membership: {
        async delete({ args, query }) {
          await query(args);
          throw new Error("injected delete failure");
        },
      },
    },
  });
  const move = moves[0];
  expect.assert(move);
  await expect(transferMembership(failing, move)).rejects.toThrow(
    "injected delete failure"
  );
  expect(
    await db.membership.findUnique({ where: { id: move.membershipId } })
  ).toMatchObject({ clubId: origin });
  expect(await db.membership.count({ where: { clubId: destination } })).toBe(0);
  await transferMembership(db, move);
  expect(await db.membership.count({ where: { clubId: destination } })).toBe(1);
});

it("prevents concurrent transfers from removing both coordinators", async () => {
  const { origin, destination, moves } = await transferFixture();
  let ready = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const racing = db.$extends({
    query: {
      membership: {
        async findMany({ args, query }) {
          const rows = await query(args);
          ready += 1;
          if (ready === 2) {
            release();
          }
          await barrier;
          return rows;
        },
      },
    },
  });
  const results = await Promise.allSettled(
    moves.map((move) => transferMembership(racing, move))
  );
  const loser = moves.find((_, index) => results[index]?.status === "rejected");
  expect.assert(loser);
  await expect(transferMembership(db, loser)).rejects.toMatchObject({
    code: "LAST_COORDINATOR",
  });
  expect(
    await db.membership.count({
      where: { clubId: origin, role: "COORDINATOR" },
    })
  ).toBe(1);
  expect(await db.membership.count({ where: { clubId: destination } })).toBe(1);
});

const hooks = vi.hoisted(() => ({
  send: vi.fn(),
  afterPlayerRead: vi.fn(),
  beforeClaim: vi.fn(),
  beforeConsentWrite: vi.fn(),
  beforeEndpointWrite: vi.fn(),
}));

const pushDb = db.$extends({
  query: {
    player: {
      async findMany({ args, query }) {
        const players = await query(args);
        await hooks.afterPlayerRead();
        return players;
      },
      update({ args, query }) {
        hooks.beforeConsentWrite();
        return query(args);
      },
    },
    pushDispatch: {
      $allOperations({ operation, args, query }) {
        if (operation.startsWith("create")) {
          hooks.beforeClaim();
        }
        return query(args);
      },
    },
    pushSubscription: {
      $allOperations({ operation, args, query }) {
        if (operation === "upsert" || operation.startsWith("delete")) {
          hooks.beforeEndpointWrite();
        }
        return query(args);
      },
    },
  },
});

vi.mock("@repo/database", () => ({
  get database() {
    return pushDb;
  },
}));
vi.mock(import("../../push-notifications/send"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendPush: hooks.send,
}));
vi.mock(import("../recompute-player-streak"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    recomputeAndPersistPlayerStreak: vi.fn(
      actual.recomputeAndPersistPlayerStreak
    ),
  };
});

const P256DH = "B".repeat(87);
const AUTH = "a".repeat(22);
const delivered = { sent: 1, failed: 0, uncertain: 0, expired: 0 };

function stubVapid() {
  vi.stubEnv("VAPID_PUBLIC_KEY", "B".repeat(87));
  vi.stubEnv("VAPID_PRIVATE_KEY", "k".repeat(43));
  vi.stubEnv("VAPID_SUBJECT", "push@loadzone.test");
}

async function pushFixture() {
  const slug = randomUUID();
  cleanup(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetAllMocks();
    await db.club.deleteMany({ where: { slug } });
  });
  const player = await db.player.create({
    data: {
      name: "Player",
      team: {
        create: { name: "Team", club: { create: { name: "Club", slug } } },
      },
    },
    include: { team: true },
  });
  const endpoint = `https://push.example/${slug}`;
  function register(target = endpoint, replaces: string[] = []) {
    return registerPushDevice({
      token: player.token,
      subscription: {
        endpoint: target,
        keys: { p256dh: P256DH, auth: AUTH },
      },
      replaces,
    });
  }
  function remove(target = endpoint) {
    return removePushDevice({ token: player.token, endpoint: target });
  }
  async function state() {
    const row = await db.player.findUniqueOrThrow({
      where: { id: player.id },
      include: { subscriptions: { orderBy: { endpoint: "asc" } } },
    });
    return [
      row.reminderConsentState,
      row.subscriptions.map((sub) => sub.endpoint),
    ];
  }
  return { player, endpoint, register, remove, state };
}

it.each([
  "register",
  "remove",
] as const)("rolls back %s on either write failure and allows retry", async (operation) => {
  const { endpoint, register, remove, state } = await pushFixture();
  const registering = operation === "register";
  const write = registering ? register : remove;
  if (!registering) {
    expect(await register()).toBe(true);
  }
  const initial = registering ? ["ELIGIBLE", []] : ["OPTED_IN", [endpoint]];
  for (const hook of [hooks.beforeConsentWrite, hooks.beforeEndpointWrite]) {
    hook.mockImplementationOnce(() => {
      throw new Error("injected write failure");
    });
    await expect(write()).rejects.toThrow("injected write failure");
    expect(await state()).toEqual(initial);
  }
  await write();
  expect(await state()).toEqual(
    registering ? ["OPTED_IN", [endpoint]] : ["OPTED_OUT", []]
  );
});

it("removes one device at a time and opts out only after the last", async () => {
  const { endpoint, register, remove, state } = await pushFixture();
  const second = `${endpoint}-second`;
  const third = `${endpoint}-third`;
  await register();
  await register(second);
  await register(third, [second]);
  expect(await state()).toEqual(["OPTED_IN", [endpoint, third]]);
  await remove();
  expect(await state()).toEqual(["OPTED_IN", [third]]);
  await remove(third);
  expect(await state()).toEqual(["OPTED_OUT", []]);
});

it("never deletes another player's subscription and takes over a shared device", async () => {
  const { player, register, remove, state, endpoint } = await pushFixture();
  const other = await db.player.create({
    data: { name: "Other", teamId: player.teamId },
  });
  await db.pushSubscription.create({
    data: { playerId: other.id, endpoint, p256dh: P256DH, auth: AUTH },
  });
  await remove();
  await register(`${endpoint}-own`, [endpoint]);
  expect(
    await db.pushSubscription.count({ where: { playerId: other.id } })
  ).toBe(1);
  await register();
  expect(
    await db.pushSubscription.count({ where: { playerId: other.id } })
  ).toBe(0);
  expect(await state()).toEqual(["OPTED_IN", [endpoint, `${endpoint}-own`]]);
});

async function reminderFixture() {
  const { player, endpoint } = await pushFixture();
  await db.pushSubscription.create({
    data: { playerId: player.id, endpoint, p256dh: P256DH, auth: AUTH },
  });
  const session = await db.teamSession.create({
    data: {
      teamId: player.teamId,
      clubId: player.team.clubId,
      title: "Practice",
      type: "TRAINING",
      startsAt: new Date("2026-03-04T11:00:00Z"),
      endsAt: new Date("2026-03-04T12:00:00Z"),
      timezone: "UTC",
      preReminderMinutes: 60,
    },
  });
  vi.stubEnv("CRON_SECRET", "test");
  stubVapid();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-03-04T10:00:00Z"));
  const key = {
    teamSessionId: session.id,
    playerId: player.id,
    kind: "PRE_SESSION",
    origin: "AUTOMATED",
  } as const;
  const run = async () => {
    const response = await remind(
      new Request("http://localhost/api/cron/reminders", {
        headers: { authorization: "Bearer test" },
      })
    );
    return response.json();
  };
  return { run, count: () => db.pushDispatch.count({ where: key }), player };
}

it("admits one transport entrant after overlapping jobs both read an empty ledger", async () => {
  const { run, count } = await reminderFixture();
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  hooks.afterPlayerRead
    .mockImplementationOnce(() => barrier)
    .mockImplementationOnce(release);
  const ledgerCounts: number[] = [];
  hooks.send.mockImplementation(async () => {
    ledgerCounts.push(await count());
    return delivered;
  });
  const runs = await Promise.allSettled([run(), run()]);
  expect(ledgerCounts).toEqual([1]);
  expect(await count()).toBe(1);
  expect(
    runs.map((r) => r.status === "fulfilled" && r.value.sent).sort()
  ).toEqual([0, 1]);
});

it("does not start delivery when the claim fails", async () => {
  const { run, count } = await reminderFixture();
  hooks.send.mockResolvedValue(delivered);
  hooks.beforeClaim.mockImplementationOnce(() => {
    throw new Error("ledger unavailable");
  });
  await expect(run()).rejects.toThrow("ledger unavailable");
  expect(hooks.send).not.toHaveBeenCalled();
  expect(await count()).toBe(0);
  expect(await run()).toMatchObject({ sent: 1 });
});

it("respects the target, local quiet hours and the device gate before claiming", async () => {
  const { run, count, player } = await reminderFixture();
  hooks.send.mockResolvedValue(delivered);
  for (const time of ["09:59:59", "22:00:00"]) {
    vi.setSystemTime(new Date(`2026-03-04T${time}Z`));
    expect(await run()).toMatchObject({ sent: 0 });
  }
  vi.setSystemTime(new Date("2026-03-04T10:00:00Z"));
  await db.pushSubscription.deleteMany({ where: { playerId: player.id } });
  expect(await run()).toMatchObject({ sent: 0 });
  expect(hooks.beforeClaim).not.toHaveBeenCalled();
  expect(hooks.send).not.toHaveBeenCalled();
  expect(await count()).toBe(0);
});

it.each([
  {
    outcome: "no devices left",
    sent: 0,
    failed: 0,
    uncertain: 0,
    expired: 1,
    retained: 0,
  },
  {
    outcome: "explicit rejection",
    sent: 0,
    failed: 1,
    uncertain: 0,
    expired: 0,
    retained: 0,
  },
  {
    outcome: "partial send",
    sent: 1,
    failed: 1,
    uncertain: 0,
    expired: 0,
    retained: 1,
  },
  {
    outcome: "provider timeout",
    sent: 0,
    failed: 1,
    uncertain: 1,
    expired: 0,
    retained: 1,
  },
])("retries only known zero sends after $outcome", async ({
  sent,
  failed,
  uncertain,
  expired,
  retained,
}) => {
  const { run, count } = await reminderFixture();
  hooks.send
    .mockResolvedValueOnce({ sent, failed, uncertain, expired })
    .mockResolvedValue(delivered);
  expect(await run()).toMatchObject({ sent, uncertain, expired });
  expect(await count()).toBe(retained);
  expect(await run()).toMatchObject({ sent: 1 - retained });
  expect(hooks.send).toHaveBeenCalledTimes(2 - retained);
  expect(await count()).toBe(1);
});

it("claims nothing while VAPID is missing", async () => {
  const { run, count } = await reminderFixture();
  hooks.send.mockResolvedValue(delivered);
  vi.stubEnv("VAPID_PRIVATE_KEY", "");
  vi.spyOn(console, "error").mockImplementationOnce(vi.fn());
  expect(await run()).toEqual({ status: "disabled" });
  expect(await count()).toBe(0);
  stubVapid();
  expect(await run()).toMatchObject({ sent: 1 });
});

it("keeps the claim when delivery throws after a possible send", async () => {
  const { run, count } = await reminderFixture();
  hooks.send.mockRejectedValueOnce(new Error("delivery unknown"));
  await expect(run()).rejects.toThrow("delivery unknown");
  expect(await count()).toBe(1);
  expect(await run()).toMatchObject({ sent: 0 });
  expect(hooks.send).toHaveBeenCalledOnce();
});

it("rolls back invitation acceptance when the final status write fails", async () => {
  const id = randomUUID();
  const email = `${id}@example.test`;
  cleanup(async () => {
    await db.club.delete({ where: { id } });
    await db.user.deleteMany({ where: { email } });
    await db.user.delete({ where: { id } });
  });
  await db.user.create({ data: { id, email: `operator-${email}` } });
  await db.club.create({ data: { id, name: "Invite Club", slug: id } });
  const clock = { now: () => new Date() };
  const invite = await issueStaffInvitation(db, clock, {
    actor: { kind: "platform" },
    actorUserId: id,
    clubId: id,
    email,
    role: "STAFF",
    acceptUrlForToken: (token) => `https://app.test/invite/${token}`,
  });
  const input = {
    rawToken: invite.rawToken,
    password: "fixture-password",
    hashPassword: async () => "fixture-hash",
  };
  const failing = db.$extends({
    query: {
      staffInvitation: {
        async update({ args, query }) {
          await query(args);
          throw new Error("injected invitation status failure");
        },
      },
    },
  });
  await expect(acceptStaffInvitation(failing, clock, input)).rejects.toThrow(
    "injected invitation status failure"
  );
  expect(await db.user.findUnique({ where: { email } })).toBeNull();
  expect(await db.membership.count({ where: { clubId: id } })).toBe(0);
  expect(
    await db.staffInvitation.findUnique({ where: { id: invite.invitationId } })
  ).toMatchObject({ status: "PENDING" });

  const accepted = await acceptStaffInvitation(db, clock, input);
  expect(accepted.createdUser).toBe(true);
  expect(
    await db.membership.findUnique({ where: { id: accepted.membershipId } })
  ).toMatchObject({ clubId: id, userId: accepted.userId, role: "STAFF" });
  await expect(acceptStaffInvitation(db, clock, input)).rejects.toMatchObject({
    code: "INVITE_USED",
  });
});

it("characterizes overlapping questionnaire initialization and reuses the live version", async () => {
  const id = randomUUID();
  cleanup(async () => {
    await db.club.delete({ where: { id } });
  });
  await db.club.create({
    data: {
      id,
      slug: id,
      name: "Fixture Club",
      teams: { create: { id, name: "Fixture Team" } },
    },
  });

  const { pending } = await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "CheckInQuestionnaire" IN SHARE MODE`;
    const calls = Promise.allSettled([
      ensureLiveQuestionnaireVersion(db, id),
      ensureLiveQuestionnaireVersion(db, id),
    ]);
    await vi.waitFor(async () => {
      const locks = await tx.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting
        FROM pg_locks
        WHERE relation = '"CheckInQuestionnaire"'::regclass
          AND mode = 'RowExclusiveLock' AND NOT granted
      `;
      expect(locks).toEqual([{ waiting: 2 }]);
    });
    return { pending: calls };
  });
  const results = await pending;
  const stored = await db.checkInQuestionnaire.findUniqueOrThrow({
    where: { teamId: id },
    include: { versions: { include: { items: true } } },
  });
  expect(stored.versions).toMatchObject([
    { id: stored.liveVersionId, number: 1, presetCode: "long" },
  ]);
  expect(stored.versions[0]?.items.length).toBeGreaterThan(0);
  expect(results).toEqual(
    expect.arrayContaining([
      { status: "fulfilled", value: stored.liveVersionId },
      {
        status: "rejected",
        reason: expect.objectContaining({
          code: "P2002",
          meta: expect.objectContaining({ modelName: "CheckInQuestionnaire" }),
        }),
      },
    ])
  );
  expect(await ensureLiveQuestionnaireVersion(db, id, "short")).toBe(
    stored.liveVersionId
  );
  expect(
    await db.questionnaireVersion.count({
      where: { questionnaireId: stored.id },
    })
  ).toBe(1);
});

it("rolls back operator club creation if the first invitation fails", async () => {
  const id = randomUUID();
  cleanup(async () => {
    await db.club.deleteMany({ where: { slug: id } });
    await db.user.delete({ where: { id } });
  });
  await db.user.create({ data: { id, email: `operator-${id}@example.test` } });
  const failing = db.$extends({
    query: {
      staffInvitation: {
        async create({ args, query }) {
          await query(args);
          throw new Error("injected first invitation failure");
        },
      },
    },
  });
  await expect(
    createClubWithFirstCoordinator(
      failing,
      { now: () => new Date() },
      {
        actor: { kind: "platform" },
        actorUserId: id,
        name: id,
        email: `invitee-${id}@example.test`,
        acceptUrlForToken: (token) => `https://app.test/invite/${token}`,
      }
    )
  ).rejects.toThrow("injected first invitation failure");
  expect(await db.club.findUnique({ where: { slug: id } })).toBeNull();
});

it("rolls back a password change if consuming the reset token fails", async () => {
  const id = randomUUID();
  const email = `${id}@example.test`;
  cleanup(async () => {
    await db.user.delete({ where: { id } });
  });
  await db.user.create({
    data: { id, email, passwordHash: "old-fixture-hash" },
  });
  const clock = { now: () => new Date() };
  const rawToken = randomUUID();
  await requestPasswordReset(db, clock, {
    email,
    createToken: () => rawToken,
    resetUrlForToken: (token) => `https://app.test/reset-password/${token}`,
  });
  const input = {
    rawToken,
    password: "fixture-password",
    hashPassword: async () => "new-fixture-hash",
  };
  const failing = db.$extends({
    query: {
      passwordResetToken: {
        async update({ args, query }) {
          await query(args);
          throw new Error("injected reset token failure");
        },
      },
    },
  });
  await expect(completePasswordReset(failing, clock, input)).rejects.toThrow(
    "injected reset token failure"
  );
  expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({
    passwordHash: "old-fixture-hash",
  });
  await expect(completePasswordReset(db, clock, input)).resolves.toEqual({
    userId: id,
  });
  await expect(completePasswordReset(db, clock, input)).rejects.toMatchObject({
    code: "RESET_USED",
  });
});

it("keeps a last coordinator when a transfer and a demotion overlap", async () => {
  const { origin, moves } = await transferFixture();
  const [move, other] = moves;
  expect.assert(move && other);
  const demotion = {
    actor: { kind: "platform" },
    clubId: origin,
    membershipId: other.membershipId,
    role: "STAFF",
  } as const;

  let ready = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const racing = db.$extends({
    query: {
      membership: {
        async findMany({ args, query }) {
          const rows = await query(args);
          ready += 1;
          if (ready === 2) {
            release();
          }
          await barrier;
          return rows;
        },
      },
    },
  });

  const results = await Promise.allSettled([
    transferMembership(racing, move),
    changeMembershipRole(racing, demotion),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled")
  ).toHaveLength(1);
  expect(
    await db.membership.count({
      where: { clubId: origin, role: "COORDINATOR" },
    })
  ).toBe(1);
  const retry =
    results[0]?.status === "rejected"
      ? transferMembership(db, move)
      : changeMembershipRole(db, demotion);
  await expect(retry).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
});

async function injuryFixture() {
  const slug = randomUUID();
  cleanup(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  const { id, teamId } = await db.player.create({
    data: {
      name: "Player",
      team: {
        create: {
          name: "Team",
          timezone: "UTC",
          club: { create: { name: "Club", slug } },
          seasons: {
            create: {
              name: "Season",
              startDate: new Date("2020-01-01"),
              endDate: new Date("2100-01-01"),
            },
          },
        },
      },
    },
  });
  const register = (tx: Prisma.TransactionClient) =>
    tx.injury.create({
      data: {
        playerId: id,
        teamId,
        startDate: new Date("2026-01-01"),
        cause: "Fixture",
        regions: { create: { regionId: "KNEE_R" } },
      },
    });
  const state = async () => {
    const player = await db.player.findUniqueOrThrow({
      where: { id },
      include: { injuries: true },
    });
    return { status: player.status, injuries: player.injuries.length };
  };
  return { player: { id, timeZone: "UTC" }, register, state };
}

async function waitForBlockedWriter() {
  await vi.waitFor(async () => {
    const [locks] = await db.$queryRaw<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_locks WHERE NOT granted
    `;
    if (locks?.waiting !== 1) {
      throw new Error("Expected one writer waiting for the player row");
    }
  });
}

it("rolls back an injury when the last write fails and saves it once on retry", async () => {
  const { player, register, state } = await injuryFixture();
  vi.mocked(recomputeAndPersistPlayerStreak).mockImplementationOnce(
    async (tx, playerId) => {
      await tx.player.update({
        where: { id: playerId },
        data: { currentStreak: 0 },
      });
      throw new Error("injected streak failure");
    }
  );
  await expect(changePlayerInjuries(db, player, register)).rejects.toThrow(
    "injected streak failure"
  );
  expect(await state()).toEqual({ status: "AVAILABLE", injuries: 0 });
  await changePlayerInjuries(db, player, register);
  expect(await state()).toEqual({ status: "INJURED", injuries: 1 });
});

it("clears the injured status when the last two injuries close at the same time", async () => {
  const { player, register, state } = await injuryFixture();
  const first = await changePlayerInjuries(db, player, register);
  const second = await changePlayerInjuries(db, player, register);
  const close = (id: string) => (tx: Prisma.TransactionClient) =>
    tx.injury.update({ where: { id }, data: { endDate: new Date() } });

  const { overlapping } = await changePlayerInjuries(db, player, async (tx) => {
    await close(first.id)(tx);
    const pending = changePlayerInjuries(db, player, close(second.id));
    await waitForBlockedWriter();
    return { overlapping: pending };
  });
  await overlapping;
  expect(await state()).toEqual({ status: "AVAILABLE", injuries: 2 });
});

it("marks the player injured when an injury overlaps a status edit", async () => {
  const { player, register, state } = await injuryFixture();
  await db.player.update({
    where: { id: player.id },
    data: { status: "INJURED" },
  });

  const { overlapping } = await db.$transaction(async (tx) => {
    await tx.player.update({
      where: { id: player.id },
      data: { status: "AVAILABLE" },
    });
    expect(
      await playerHasActiveInjury(tx, player.id, "2026-01-01", "UTC")
    ).toBe(false);
    const pending = changePlayerInjuries(db, player, register);
    await waitForBlockedWriter();
    return { overlapping: pending };
  });
  await overlapping;
  expect(await state()).toEqual({ status: "INJURED", injuries: 1 });
});

const heartRateKey = /\bhr\b|heart rate|red zone/i;

it("stores confirmed Catapult splits and atomically replaces them using team aliases", async () => {
  const slug = randomUUID();
  cleanup(async () => {
    await db.club.delete({ where: { slug } });
  });
  const club = await db.club.create({ data: { name: "Fixture Club", slug } });
  const luma = await db.player.create({
    data: {
      name: "Luma Fable",
      team: { create: { name: "Fable XI", clubId: club.id } },
    },
  });
  const tavi = await db.player.create({
    data: { name: "Tavi Quartz", teamId: luma.teamId },
  });
  const other = await db.player.create({
    data: {
      name: "Luma Fable",
      team: { create: { name: "Quartz XI", clubId: club.id } },
    },
  });
  const match = {
    teamId: luma.teamId,
    clubId: club.id,
    title: "Fixture Match",
    type: "MATCH",
    startsAt: new Date("2023-03-15T09:00:00Z"),
    endsAt: new Date("2023-03-15T11:00:00Z"),
    timezone: "UTC",
  } as const;
  const session = await db.teamSession.create({
    data: {
      ...match,
      durationMinutes: 120,
      attendance: {
        create: [
          { playerId: luma.id, minutesPlayed: 64 },
          { playerId: tavi.id, minutesPlayed: 0 },
        ],
      },
    },
  });
  const cancelled = await db.teamSession.create({
    data: { ...match, status: "CANCELLED" },
  });
  const rows = parseCatapultCsv(catapultCsv);
  const input = { teamSessionId: session.id, teamId: luma.teamId, rows };
  const lumaLoad = {
    csvName: "Luma Fable",
    playerId: luma.id,
    minutesPlayed: 64,
  };
  const taviLoad = {
    csvName: "Tavi Quartz",
    playerId: tavi.id,
    minutesPlayed: 33,
  };

  const preview = await previewCatapultImport(db, input);
  expect(preview).toMatchObject({
    session: {
      title: "Fixture Match",
      startsAt: match.startsAt,
      type: "MATCH",
    },
    replacedPlayers: 0,
    assumedMinutes: 95,
  });
  expect(preview?.roster).toEqual([
    { id: luma.id, name: "Luma Fable", minutesPlayed: 64 },
    { id: tavi.id, name: "Tavi Quartz", minutesPlayed: null },
  ]);
  expect(preview?.players).toHaveLength(12);
  expect(preview?.players.slice(0, 2)).toMatchObject([
    { csvName: "Luma Fable", status: "suggested", suggestedPlayerId: luma.id },
    { csvName: "Tavi Quartz", status: "suggested", suggestedPlayerId: tavi.id },
  ]);
  expect(
    await previewCatapultImport(db, { ...input, teamId: other.teamId })
  ).toBeNull();
  expect(
    await previewCatapultImport(db, { ...input, teamSessionId: cancelled.id })
  ).toBeNull();

  const rejected = (players: (typeof lumaLoad)[]) =>
    expect(replaceCatapultImport(db, { ...input, players })).rejects;
  await rejected([]).toThrow("Confirm at least one");
  await rejected([{ ...lumaLoad, csvName: "Nobody" }]).toThrow(
    "Unknown or repeated"
  );
  await rejected([lumaLoad, { ...taviLoad, csvName: "Luma Fable" }]).toThrow(
    "Unknown or repeated"
  );
  await rejected([{ ...lumaLoad, playerId: other.id }]).toThrow(
    "not in the roster"
  );
  await rejected([lumaLoad, { ...taviLoad, playerId: luma.id }]).toThrow(
    "same player"
  );
  await rejected([{ ...lumaLoad, minutesPlayed: 0 }]).toThrow(
    "positive whole number"
  );
  await rejected([{ ...lumaLoad, minutesPlayed: 1.5 }]).toThrow(
    "positive whole number"
  );
  await expect(
    replaceCatapultImport(db, {
      ...input,
      teamId: other.teamId,
      players: [lumaLoad],
    })
  ).rejects.toThrow("Team session not found");
  await expect(
    replaceCatapultImport(db, {
      ...input,
      teamSessionId: cancelled.id,
      players: [lumaLoad],
    })
  ).rejects.toThrow("Team session not found");
  expect(await db.playerAlias.count()).toBe(0);
  expect(await db.externalLoad.count()).toBe(0);

  await replaceCatapultImport(db, { ...input, players: [lumaLoad] });
  const readLoads = () =>
    db.externalLoad.findMany({
      where: { teamSessionId: session.id },
      orderBy: [{ playerId: "asc" }, { split: "asc" }],
    });
  const readAliases = () =>
    db.playerAlias.findMany({
      where: { teamId: luma.teamId },
      orderBy: { normalizedName: "asc" },
    });
  const initial = await readLoads();
  expect(initial.map(({ split }) => split)).toEqual([
    "1st.half",
    "2nd.half",
    "all",
  ]);
  expect(initial[2]).toMatchObject({
    provider: "catapult",
    playerId: luma.id,
    hsrZones: [4, 5],
    distanceM: 10_123.4,
    hsrM: 154,
    minutesPlayed: 64,
    recordingSeconds: 5432,
    otherMetrics: {
      date: "2023-03-15",
      sessionTitle: "Fable XI v Quartz XI",
      tags: "game",
      "Sprint Distance (m)": 209.25,
      Impacts: 32,
    },
  });
  expect(JSON.stringify(initial)).not.toMatch(heartRateKey);

  const next = {
    ...input,
    rows: parseCatapultCsv(catapultCsv.replace("10.1234", "6.7")),
  };
  const nextPreview = await previewCatapultImport(db, next);
  expect(nextPreview?.replacedPlayers).toBe(1);
  expect(nextPreview?.players.slice(0, 2)).toMatchObject([
    { status: "confirmed", suggestedPlayerId: luma.id },
    { status: "suggested", suggestedPlayerId: tavi.id },
  ]);
  await expect(
    replaceCatapultImport(
      {
        $transaction: (write) =>
          db.$transaction(async (tx) => {
            await write(tx);
            throw new Error("injected Catapult replacement failure");
          }),
      },
      { ...next, players: [taviLoad] }
    )
  ).rejects.toThrow("injected Catapult replacement failure");
  expect(await readLoads()).toEqual(initial);
  expect(await readAliases()).toEqual([
    {
      teamId: luma.teamId,
      provider: "catapult",
      normalizedName: "LUMA FABLE",
      playerId: luma.id,
    },
  ]);

  await replaceCatapultImport(db, { ...next, players: [taviLoad] });
  expect(
    (await readLoads()).map(({ playerId, split, minutesPlayed }) => [
      playerId,
      split,
      minutesPlayed,
    ])
  ).toEqual([
    [tavi.id, "1st.half", 33],
    [tavi.id, "2nd.half", 33],
    [tavi.id, "all", 33],
  ]);

  await replaceCatapultImport(db, {
    ...next,
    players: [{ ...lumaLoad, minutesPlayed: 55 }, taviLoad],
  });
  const both = await readLoads();
  expect(both).toHaveLength(6);
  expect(
    both
      .filter(({ playerId }) => playerId === luma.id)
      .map(({ split, distanceM, minutesPlayed }) => [
        split,
        distanceM,
        minutesPlayed,
      ])
  ).toEqual([
    ["1st.half", 5234.5, 55],
    ["2nd.half", 4888.9, 55],
    ["all", 6700, 55],
  ]);

  await db.playerAlias.deleteMany({ where: { teamId: luma.teamId } });
  await replaceCatapultImport(db, {
    ...input,
    rows: parseCatapultCsv(catapultCsv.replaceAll("Tavi Quartz", "Lúma Fable")),
    players: [lumaLoad, { ...taviLoad, csvName: "Lúma Fable" }],
  });
  expect(await readLoads()).toHaveLength(6);
  expect(await readAliases()).toEqual([]);

  await db.player.update({
    where: { id: luma.id },
    data: { isArchived: true },
  });
  const afterArchive = await previewCatapultImport(db, input);
  expect(afterArchive?.players[0]).toMatchObject({
    csvName: "Luma Fable",
    suggestedPlayerId: luma.id,
  });
  await replaceCatapultImport(db, { ...input, players: [lumaLoad] });
  expect((await readLoads()).map(({ playerId }) => playerId)).toEqual([
    luma.id,
    luma.id,
    luma.id,
  ]);

  await db.player.update({
    where: { id: tavi.id },
    data: { isArchived: true },
  });
  await rejected([taviLoad]).toThrow("not in the roster");
});

async function playerGoogleFixture() {
  const slug = randomUUID();
  cleanup(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  const player = await db.player.create({
    data: {
      name: "Player",
      team: {
        create: { name: "Team", club: { create: { name: "Club", slug } } },
      },
    },
    include: { team: true },
  });
  return {
    identity: { subject: slug, email: `${slug}@example.test` },
    invitation: {
      playerId: player.id,
      clubId: player.team.clubId,
      token: player.token,
    },
    teamId: player.teamId,
  };
}

it.each([
  { overlap: "subject", samePlayer: false, sameSubject: true },
  { overlap: "player", samePlayer: true, sameSubject: false },
  { overlap: "pair", samePlayer: true, sameSubject: true },
])("handles Google links racing for the same $overlap", async ({
  samePlayer,
  sameSubject,
}) => {
  const first = await playerGoogleFixture();
  const second = await playerGoogleFixture();
  const invitation = samePlayer ? first.invitation : second.invitation;
  const identity = sameSubject ? first.identity : second.identity;

  const { pending } = await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "PlayerGoogleIdentity" IN SHARE MODE`;
    const calls = Promise.allSettled([
      linkPlayerGoogle(db, first.identity, first.invitation),
      linkPlayerGoogle(db, identity, invitation),
    ]);
    await vi.waitFor(async () => {
      const locks = await tx.$queryRaw<{ waiting: number }[]>`
        SELECT count(*)::int AS waiting
        FROM pg_locks l
        JOIN pg_stat_activity a ON a.pid = l.pid
        WHERE NOT l.granted AND a.datname = current_database()
      `;
      expect(locks).toEqual([{ waiting: 2 }]);
    });
    return { pending: calls };
  });

  const results = await pending;
  if (samePlayer && sameSubject) {
    expect(results).toEqual([
      { status: "fulfilled", value: true },
      { status: "fulfilled", value: true },
    ]);
  } else {
    expect(results).toEqual(
      expect.arrayContaining([
        { status: "fulfilled", value: true },
        { status: "fulfilled", value: false },
      ])
    );
  }
  expect(await db.playerGoogleIdentity.count()).toBe(1);
});

it("requires the exact player invitation and a player without a legacy user", async () => {
  const { identity, invitation } = await playerGoogleFixture();
  const other = await playerGoogleFixture();
  for (const invalid of [
    { ...invitation, token: other.invitation.token },
    { ...invitation, playerId: other.invitation.playerId },
    { ...invitation, clubId: other.invitation.clubId },
  ]) {
    expect(await linkPlayerGoogle(db, identity, invalid)).toBe(false);
  }

  const user = await db.user.create({ data: { email: other.identity.email } });
  cleanup(async () => {
    await db.user.delete({ where: { id: user.id } });
  });
  await db.player.update({
    where: { id: invitation.playerId },
    data: { userId: user.id },
  });

  expect(await linkPlayerGoogle(db, identity, invitation)).toBe(false);
  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
});

it("rejects a normalized staff email or an existing Google account subject", async () => {
  const { identity, invitation } = await playerGoogleFixture();
  const staffSubject = randomUUID();
  const user = await db.user.create({
    data: {
      email: identity.email.toUpperCase(),
      accounts: {
        create: {
          provider: "google",
          providerAccountId: staffSubject,
          type: "oauth",
        },
      },
    },
  });
  cleanup(async () => {
    await db.user.delete({ where: { id: user.id } });
  });
  expect(
    await linkPlayerGoogle(
      db,
      { ...identity, email: ` ${identity.email} ` },
      invitation
    )
  ).toBe(false);
  expect(
    await linkPlayerGoogle(
      db,
      { subject: staffSubject, email: `other-${identity.email}` },
      invitation
    )
  ).toBe(false);
  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
  expect(await googlePlayerToken(db, staffSubject)).toBeNull();
});

it("resolves only active players in the club that authorized the Google link", async () => {
  const { identity, invitation, teamId } = await playerGoogleFixture();
  const other = await playerGoogleFixture();
  const where = { id: invitation.playerId };

  await db.player.update({ where, data: { isArchived: true } });
  expect(await linkPlayerGoogle(db, identity, invitation)).toBe(false);
  await db.player.update({ where, data: { isArchived: false } });
  expect(await linkPlayerGoogle(db, identity, invitation)).toBe(true);
  expect(await linkPlayerGoogle(db, identity, invitation)).toBe(true);
  expect(await googlePlayerToken(db, identity.subject)).toBe(invitation.token);

  await db.player.update({ where, data: { isArchived: true } });
  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
  expect(await linkPlayerGoogle(db, identity, other.invitation)).toBe(false);

  await db.player.update({
    where,
    data: { isArchived: false, teamId: other.teamId },
  });
  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
  expect(
    await linkPlayerGoogle(db, identity, {
      ...invitation,
      clubId: other.invitation.clubId,
    })
  ).toBe(false);

  await db.player.update({ where, data: { teamId } });
  expect(await googlePlayerToken(db, identity.subject)).toBe(invitation.token);
});

it("rejects a Google link when a concurrent archive commits first", async () => {
  const { identity, invitation } = await playerGoogleFixture();
  const { pending } = await db.$transaction(async (tx) => {
    await tx.player.update({
      where: { id: invitation.playerId },
      data: { isArchived: true },
    });
    const link = linkPlayerGoogle(db, identity, invitation);
    await waitForBlockedWriter();
    return { pending: link };
  });
  await expect(pending).resolves.toBe(false);
  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
});

it("deletes the Google binding with the player", async () => {
  const { identity, invitation } = await playerGoogleFixture();
  expect(await linkPlayerGoogle(db, identity, invitation)).toBe(true);

  await db.player.delete({ where: { id: invitation.playerId } });

  expect(await googlePlayerToken(db, identity.subject)).toBeNull();
  expect(
    await db.playerGoogleIdentity.count({
      where: { subject: identity.subject },
    })
  ).toBe(0);
});
