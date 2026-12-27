// @vitest-environment node

import { beforeEach, expect, it, vi } from "vitest";
import { updatePlayer } from "@/features/players/actions/player-actions";

const stubs = vi.hoisted(() => ({
  committed: { status: "INJURED" },
  openInjuries: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: stubs.redirect }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    activeTeam: { id: "team-1", timezone: "Europe/Madrid" },
  }),
}));
vi.mock("@repo/database", () => ({
  database: {
    $transaction: async (operation: (tx: object) => Promise<unknown>) => {
      const pending = { ...stubs.committed };
      await operation({
        player: {
          update: ({ data }: { data: { status: string } }) => {
            pending.status = data.status;
          },
        },
        injury: { count: stubs.openInjuries },
      });
      stubs.committed = pending;
    },
  },
}));

function availableForm() {
  const form = new FormData();
  form.set("id", "player-1");
  form.set("name", "Nombre");
  form.set("status", "AVAILABLE");
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  stubs.committed = { status: "INJURED" };
});

it("keeps the player injured while an injury is open", async () => {
  stubs.openInjuries.mockResolvedValue(1);

  expect(await updatePlayer({ success: false }, availableForm())).toEqual({
    success: false,
    error:
      "No se puede cambiar el estado mientras haya una lesión abierta. Cierra la lesión primero.",
  });
  expect(stubs.committed.status).toBe("INJURED");
  expect(stubs.redirect).not.toHaveBeenCalled();
});

it("saves the new status when no injury is open", async () => {
  stubs.openInjuries.mockResolvedValue(0);

  await updatePlayer({ success: false }, availableForm());

  expect(stubs.committed.status).toBe("AVAILABLE");
  expect(stubs.redirect).toHaveBeenCalledWith("/players");
});
