import { toWallClock } from "@repo/database/team-time";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type EditableSession,
  EditSessionForm,
} from "./components/edit-session-form";
import { SessionForm } from "./components/session-form";

type Saved = { startsAt: Date; endsAt: Date };

const { saved, push } = vi.hoisted(() => ({
  saved: { current: null as Saved | null, failNext: false },
  push: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    club: { id: "club-1" },
    activeTeam: { id: "team-1", timezone: "Europe/Madrid" },
    membershipId: "membership-1",
  }),
}));
vi.mock("@repo/database", () => {
  const save = ({ data }: { data: Saved }) => {
    if (saved.failNext) {
      saved.failNext = false;
      return Promise.reject(new Error("Database unavailable"));
    }
    saved.current = data;
    return Promise.resolve({ id: "session-1" });
  };
  return {
    database: {
      teamSession: {
        findFirst: async () => ({ id: "session-1", seriesId: null }),
        findMany: async () => [],
        create: save,
        update: save,
      },
    },
  };
});

const session: EditableSession = {
  id: "session-1",
  title: "Entrenamiento",
  description: "",
  type: "TRAINING",
  visibility: "TEAM_PRIVATE",
  location: "",
  notes: "",
  startsAt: "2026-12-30T18:00",
  endsAt: "2026-12-30T19:20",
  preReminderMinutes: null,
  postReminderMinutes: null,
  isRecurring: false,
};

function field(label: string): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(label);
}

function type(label: string, value: string): void {
  fireEvent.change(field(label), { target: { value } });
}

async function submit(name: string): Promise<void> {
  const { form } = screen.getByRole<HTMLButtonElement>("button", { name });
  if (!form) {
    throw new Error(`"${name}" is outside a form`);
  }
  await act(async () => {
    fireEvent.submit(form);
  });
}

function savedTimes(): string[] {
  return saved.current
    ? [saved.current.startsAt, saved.current.endsAt].map((instant) =>
        toWallClock(instant, "Europe/Madrid")
      )
    : [];
}

describe.each([
  "UTC",
  "Europe/Madrid",
])("session start time on a %s server", (timeZone) => {
  beforeEach(() => {
    vi.stubEnv("TZ", timeZone);
    saved.current = null;
    saved.failNext = false;
    push.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("saves the typed start of a new session, also after a failed save", async () => {
    render(<SessionForm date="2026-12-30" defaultTime="18:00" />);
    type("Hora", "20:35");
    saved.failNext = true;

    await submit("Crear sesión");
    expect(saved.current).toBeNull();
    expect(field("Hora").value).toBe("20:35");

    await submit("Crear sesión");
    expect(savedTimes()).toEqual(["2026-12-30T20:35", "2026-12-30T21:55"]);
    expect(push).toHaveBeenCalledWith("/sessions");
  });

  it("keeps the typed start of an edit that was rejected, then saves it", async () => {
    render(<EditSessionForm locations={[]} session={session} />);
    type("Título", "Rondos");
    type("Empieza", "2026-12-30T20:35");

    await submit("Guardar cambios");
    expect(saved.current).toBeNull();
    expect(field("Empieza").value).toBe("2026-12-30T20:35");
    expect(field("Título").value).toBe("Rondos");

    type("Termina", "2026-12-30T21:50");
    await submit("Guardar cambios");
    expect(savedTimes()).toEqual(["2026-12-30T20:35", "2026-12-30T21:50"]);
    expect(push).toHaveBeenCalledWith("/sessions/session-1");
  });
});
