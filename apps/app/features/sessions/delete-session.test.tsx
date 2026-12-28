import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteSession } from "./actions/session-actions";
import {
  SessionDetailBody,
  type SessionDetailModel,
} from "./components/session-detail-body";

type Where = { id: string; teamId: string };

const { rows, staff, push, toast } = vi.hoisted(() => ({
  rows: new Map<string, { teamId: string }>(),
  staff: { signedIn: true, databaseDown: false },
  push: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@repo/design-system/components/sonner", () => ({ toast }));
vi.mock("@/features/physical-tests/actions", () => ({
  setSessionTest: vi.fn(),
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () =>
    staff.signedIn
      ? { club: { id: "club-1" }, activeTeam: { id: "team-1" } }
      : null,
}));
vi.mock("@repo/database", () => ({
  database: {
    teamSession: {
      deleteMany: ({ where }: { where: Where }) => {
        if (staff.databaseDown) {
          return Promise.reject(new Error("Database unavailable"));
        }
        const found = rows.get(where.id)?.teamId === where.teamId;
        if (found) {
          rows.delete(where.id);
        }
        return Promise.resolve({ count: found ? 1 : 0 });
      },
    },
  },
}));

function renderSession(status: SessionDetailModel["status"]): void {
  render(
    <SessionDetailBody
      lineup={null}
      session={{
        id: "own",
        title: "MD-1",
        description: null,
        location: null,
        notes: null,
        type: "TRAINING",
        status,
        startsAt: new Date("2026-12-30T18:00:00"),
        endsAt: new Date("2026-12-30T19:20:00"),
        seriesId: null,
        preReminderMinutes: null,
        postReminderMinutes: null,
        sharedMinutes: null,
        externalLoads: [],
      }}
      tests={{ kinds: [], date: "2026-12-30", today: "2026-12-28" }}
      training={null}
    />
  );
}

async function press(button: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(button);
  });
}

async function openConfirmation() {
  await press(screen.getByRole("button", { name: "Eliminar sesión" }));
  return within(screen.getByRole("alertdialog"));
}

beforeEach(() => {
  rows.clear();
  rows.set("own", { teamId: "team-1" });
  rows.set("other", { teamId: "team-2" });
  staff.signedIn = true;
  staff.databaseDown = false;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("deleting a session", () => {
  it.each([
    "SCHEDULED",
    "COMPLETED",
    "CANCELLED",
  ] as const)("deletes a %s session only once confirmed", async (status) => {
    renderSession(status);

    const dismissed = await openConfirmation();
    await press(dismissed.getByRole("button", { name: "Volver" }));
    expect([...rows.keys()]).toEqual(["own", "other"]);

    const confirmed = await openConfirmation();
    await press(confirmed.getByRole("button", { name: "Eliminar sesión" }));
    expect([...rows.keys()]).toEqual(["other"]);
    expect(push).toHaveBeenCalledWith("/sessions");
    expect(toast.success).toHaveBeenCalledWith("Sesión eliminada");
  });

  it("stays on the session and says so when the delete fails", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    staff.databaseDown = true;
    renderSession("SCHEDULED");

    const dialog = await openConfirmation();
    await press(dialog.getByRole("button", { name: "Eliminar sesión" }));

    expect([...rows.keys()]).toEqual(["own", "other"]);
    expect(push).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("No se pudo eliminar la sesión.");
    expect(log).toHaveBeenCalledWith("deleteSession", expect.any(Error));
  });

  it("does not delete another team's session or act without a team", async () => {
    await expect(deleteSession("other")).resolves.toEqual({
      success: false,
      error: "Sesión no encontrada.",
    });
    staff.signedIn = false;
    await expect(deleteSession("own")).resolves.toEqual({
      success: false,
      error: "Equipo no encontrado",
    });
    expect([...rows.keys()]).toEqual(["own", "other"]);
  });
});
