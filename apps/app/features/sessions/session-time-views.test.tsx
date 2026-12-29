import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EditSessionPage from "@/app/(authenticated)/sessions/[sessionId]/edit/page";
import SessionDetailPage from "@/app/(authenticated)/sessions/[sessionId]/page";
import SessionsLayout from "@/app/(authenticated)/sessions/layout";
import NewSessionPage from "@/app/(authenticated)/sessions/new/page";
import { updateSession } from "./actions/session-actions";

const { state, redirect } = vi.hoisted(() => ({
  state: {
    timezone: "Europe/Madrid",
    session: { startsAt: new Date(0), endsAt: new Date(0) },
  },
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect,
  usePathname: () => "/sessions/session-1",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/components/layouts/header", () => ({ Header: () => null }));
vi.mock("@/features/sessions/actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    club: { id: "club-1" },
    activeTeam: { id: "team-1", timezone: state.timezone },
    membershipId: "membership-1",
  }),
}));
vi.mock("@repo/database", () => {
  const row = () => ({
    id: "session-1",
    title: "Entrenamiento",
    description: null,
    location: null,
    notes: null,
    type: "TRAINING",
    visibility: "TEAM_PRIVATE",
    status: "SCHEDULED",
    seriesId: null,
    sharedMinutes: null,
    durationMinutes: null,
    preReminderMinutes: null,
    postReminderMinutes: null,
    physicalTests: [],
    externalLoads: [],
    attendance: [],
    lineup: null,
    ...state.session,
  });
  return {
    database: {
      player: { findMany: async () => [] },
      physicalTestResult: { findMany: async () => [] },
      teamSession: {
        findFirst: async () => row(),
        findMany: async () => [row()],
        update: async ({ data }: { data: typeof state.session }) => {
          state.session = { startsAt: data.startsAt, endsAt: data.endsAt };
        },
      },
    },
  };
});

const params = Promise.resolve({ sessionId: "session-1" });
const CLOCK = /\d{2}:\d{2}/;
const CLOCKS = /\d{2}:\d{2} - \d{2}:\d{2}/;

function store(startsAt: string, endsAt: string): void {
  state.session = { startsAt: new Date(startsAt), endsAt: new Date(endsAt) };
}

async function calendar(browserZone: string) {
  const layout = await SessionsLayout({ children: null });
  vi.stubEnv("TZ", browserZone);
  render(layout);
  const day = within(screen.getByRole("list", { name: "Semana" }))
    .getAllByRole("listitem")
    .find((item) => item.getAttribute("aria-current") === "date");
  const shown = {
    day: day?.querySelector("a")?.getAttribute("aria-label"),
    times: screen
      .getAllByRole("link", { current: "page" })
      .map((chip) => chip.textContent?.match(CLOCK)?.[0]),
  };
  vi.stubEnv("TZ", "UTC");
  return shown;
}

async function detail() {
  const page = await SessionDetailPage({ params });
  return renderToStaticMarkup(page).match(CLOCKS)?.[0];
}

async function editForm() {
  render(await EditSessionPage({ params }));
  return {
    startsAt: screen.getByLabelText<HTMLInputElement>("Empieza").value,
    endsAt: screen.getByLabelText<HTMLInputElement>("Termina").value,
  };
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubEnv("TZ", "UTC");
  state.timezone = "Europe/Madrid";
  redirect.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("one session time on every staff screen, from a UTC server", () => {
  it.each([
    {
      name: "summer",
      stored: ["2026-07-06T16:00:00.000Z", "2026-07-06T17:20:00.000Z"],
      day: "2026-07-06",
      start: "18:00",
      end: "19:20",
    },
    {
      name: "a late summer evening",
      stored: ["2026-07-06T20:30:00.000Z", "2026-07-06T21:30:00.000Z"],
      day: "2026-07-06",
      start: "22:30",
      end: "23:30",
    },
    {
      name: "just after midnight in Madrid",
      stored: ["2026-07-06T22:15:00.000Z", "2026-07-06T23:15:00.000Z"],
      day: "2026-07-07",
      start: "00:15",
      end: "01:15",
    },
    {
      name: "winter",
      stored: ["2026-12-07T17:00:00.000Z", "2026-12-07T18:20:00.000Z"],
      day: "2026-12-07",
      start: "18:00",
      end: "19:20",
    },
  ])("agrees in $name", async ({
    stored: [startsAt = "", endsAt = ""],
    day,
    start,
    end,
  }) => {
    store(startsAt, endsAt);

    for (const browserZone of ["Europe/Madrid", "America/New_York"]) {
      expect(await calendar(browserZone)).toEqual({
        day: `Crear sesión el ${day}`,
        times: [start, start],
      });
      cleanup();
    }
    expect(await detail()).toBe(`${start} - ${end}`);
    expect(await editForm()).toEqual({
      startsAt: `${day}T${start}`,
      endsAt: `${day}T${end}`,
    });
  });

  it("keeps the stored instants when an edit leaves the time alone", async () => {
    store("2026-07-06T18:00:00.000Z", "2026-07-06T19:20:00.000Z");
    const data = new FormData();
    for (const [name, value] of Object.entries({
      ...(await editForm()),
      sessionId: "session-1",
      title: "Rondos",
      type: "TRAINING",
      visibility: "TEAM_PRIVATE",
    })) {
      data.set(name, value);
    }

    expect(await updateSession({ success: false }, data)).toMatchObject({
      success: true,
    });
    expect(state.session).toEqual({
      startsAt: new Date("2026-07-06T18:00:00.000Z"),
      endsAt: new Date("2026-07-06T19:20:00.000Z"),
    });
  });

  it("reads Madrid time when the team has no usable time zone", async () => {
    state.timezone = "Not/AZone";
    store("2026-12-07T17:00:00.000Z", "2026-12-07T18:20:00.000Z");

    expect(await editForm()).toEqual({
      startsAt: "2026-12-07T18:00",
      endsAt: "2026-12-07T19:20",
    });
  });
});

describe("the default day of a new session, from a UTC server", () => {
  it.each([
    ["2026-07-06T15:30:00.000Z", "2026-07-06"],
    ["2026-07-06T16:30:00.000Z", "2026-07-07"],
  ])("at %s is %s", async (now, day) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(now));
    redirect.mockImplementation((href: string) => {
      throw new Error(href);
    });

    await expect(
      NewSessionPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow(`/sessions/new?date=${day}`);
  });
});
