import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlayerPage from "../app/[token]/page";

const db = vi.hoisted(() => ({
  player: { findUnique: vi.fn(), findMany: vi.fn() },
  dailyEntry: { findUnique: vi.fn() },
  teamSession: { findMany: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  usePathname: () => "/player-token",
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@repo/push-notifications", () => ({ readVapid: () => null }));
vi.mock("../app/[token]/actions/push-device", () => ({
  registerDevice: vi.fn(),
  removeDevice: vi.fn(),
  testDevice: vi.fn(),
}));
vi.mock("@repo/database", () => ({ database: db }));
vi.mock("@repo/database/check-in-questionnaire-store", () => ({
  ensureLiveQuestionnaireVersion: async () => "version-1",
  loadQuestionnaireVersion: async () => null,
}));
vi.mock("@repo/database/recompute-player-streak", () => ({
  recomputeAndPersistPlayerStreak: async () => null,
}));

const SESSION_TIMES = /\d{2}:\d{2} – \d{2}:\d{2}/;

async function labels(date: string) {
  vi.stubEnv("TZ", "UTC");
  const page = await PlayerPage({
    params: Promise.resolve({ token: "player-token" }),
    searchParams: Promise.resolve({ date }),
  });
  const server = renderToStaticMarkup(page).match(SESSION_TIMES)?.[0];
  vi.stubEnv("TZ", "America/New_York");
  const phoneAbroad = renderToStaticMarkup(page).match(SESSION_TIMES)?.[0];
  return { server, phoneAbroad };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Madrid session times on a UTC server", () => {
  it.each([
    {
      typed: "2026-07-06 18:00",
      startsAt: "2026-07-06T16:00:00.000Z",
      endsAt: "2026-07-06T17:00:00.000Z",
      shownOn: "2026-07-06",
      missingOn: "2026-07-07",
      shown: "18:00 – 19:00",
    },
    {
      typed: "2026-07-06 22:30",
      startsAt: "2026-07-06T20:30:00.000Z",
      endsAt: "2026-07-06T21:30:00.000Z",
      shownOn: "2026-07-06",
      missingOn: "2026-07-07",
      shown: "22:30 – 23:30",
    },
    {
      typed: "2026-12-07 18:00",
      startsAt: "2026-12-07T17:00:00.000Z",
      endsAt: "2026-12-07T18:00:00.000Z",
      shownOn: "2026-12-07",
      missingOn: "2026-12-08",
      shown: "18:00 – 19:00",
    },
    {
      typed: "2026-12-07 22:30",
      startsAt: "2026-12-07T21:30:00.000Z",
      endsAt: "2026-12-07T22:30:00.000Z",
      shownOn: "2026-12-07",
      missingOn: "2026-12-08",
      shown: "22:30 – 23:30",
    },
    {
      typed: "2026-03-29 18:00",
      startsAt: "2026-03-29T16:00:00.000Z",
      endsAt: "2026-03-29T17:00:00.000Z",
      shownOn: "2026-03-29",
      missingOn: "2026-03-30",
      shown: "18:00 – 19:00",
    },
    {
      typed: "2026-03-29 22:30",
      startsAt: "2026-03-29T20:30:00.000Z",
      endsAt: "2026-03-29T21:30:00.000Z",
      shownOn: "2026-03-29",
      missingOn: "2026-03-30",
      shown: "22:30 – 23:30",
    },
    {
      typed: "2026-10-25 18:00",
      startsAt: "2026-10-25T17:00:00.000Z",
      endsAt: "2026-10-25T18:00:00.000Z",
      shownOn: "2026-10-25",
      missingOn: "2026-10-26",
      shown: "18:00 – 19:00",
    },
    {
      typed: "2026-10-25 22:30",
      startsAt: "2026-10-25T21:30:00.000Z",
      endsAt: "2026-10-25T22:30:00.000Z",
      shownOn: "2026-10-25",
      missingOn: "2026-10-26",
      shown: "22:30 – 23:30",
    },
  ])("shows $typed on $shownOn as $shown", async ({
    startsAt,
    endsAt,
    shownOn,
    missingOn,
    shown,
  }) => {
    const session = {
      id: "session-1",
      title: "Entrenamiento",
      type: "TRAINING",
      status: "SCHEDULED",
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      physicalTests: [],
    };
    db.player.findUnique.mockResolvedValue({
      id: "player-1",
      name: "Ana",
      currentStreak: 0,
      teamId: "team-1",
      reminderConsentState: "OPTED_IN",
      subscriptions: [],
      team: { name: "Equipo", timezone: "Europe/Madrid", club: {} },
    });
    db.player.findMany.mockResolvedValue([]);
    db.dailyEntry.findUnique.mockResolvedValue(null);
    db.teamSession.findMany.mockImplementation(async ({ where }) =>
      [session].filter(
        (row) =>
          row.startsAt >= where.startsAt.gte && row.startsAt < where.startsAt.lt
      )
    );

    expect(await labels(shownOn)).toEqual({
      server: shown,
      phoneAbroad: shown,
    });
    expect(await labels(missingOn)).toEqual({
      server: undefined,
      phoneAbroad: undefined,
    });
  });
});
