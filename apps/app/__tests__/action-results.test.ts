// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateCurrentUserProfile } from "@/actions/profile-actions";
import { updatePlayerPhoto } from "@/features/players/actions/player-actions";
import { createSeason } from "@/features/seasons/actions/season-actions";
import {
  clearClubBrandingLogo,
  updateClubBranding,
} from "@/features/settings/actions/team-settings";

const stubs = vi.hoisted(() => ({
  currentUser: vi.fn(),
  getCurrentStaffContext: vi.fn(),
  findUser: vi.fn(),
  findPlayer: vi.fn(),
  findClub: vi.fn(),
  createSeason: vi.fn(),
}));

vi.mock("@repo/auth/server", () => ({ currentUser: stubs.currentUser }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));
vi.mock("@repo/database", () => ({
  database: {
    user: { findUnique: stubs.findUser },
    player: { findUnique: stubs.findPlayer },
    club: { findUnique: stubs.findClub },
    season: { create: stubs.createSeason },
  },
}));
vi.mock("@repo/database/bootstrap", () => ({
  ensureBaseFormTemplates: vi.fn(),
}));
vi.mock("@repo/database/injury-status", () => ({
  isPlayerStatusOverrideBlocked: vi.fn(),
  playerHasActiveInjury: vi.fn(),
}));

function profileForm() {
  const form = new FormData();
  form.set("name", "Nombre");
  return form;
}

function seasonForm() {
  const form = new FormData();
  form.set("name", "Temporada");
  form.set("startDate", "2026-08-01");
  form.set("preSeasonEnd", "2026-08-31");
  form.set("endDate", "2027-06-30");
  return form;
}

function imageForm(size = 1) {
  const form = new FormData();
  form.set("playerId", "player-1");
  form.set(
    "file",
    new File([new Uint8Array(size)], "photo.png", {
      type: "image/png",
    })
  );
  return form;
}

describe("action results", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
    stubs.currentUser.mockResolvedValue({ id: "staff-1", memberships: [] });
    stubs.getCurrentStaffContext.mockResolvedValue({
      activeTeam: { id: "team-1" },
      canCreateTeam: true,
      club: { id: "club-1", name: "Club" },
    });
    stubs.findUser.mockResolvedValue({ id: "staff-1", image: null });
    stubs.findPlayer.mockResolvedValue({
      id: "player-1",
      name: "Jugador",
      imageUrl: null,
    });
    stubs.findClub.mockResolvedValue({ id: "club-1", logoUrl: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns season validation feedback", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    const form = seasonForm();
    form.set("name", "");

    await expect(createSeason({ success: false }, form)).resolves.toEqual({
      success: false,
      error: "El nombre es obligatorio",
    });
    expect(stubs.createSeason).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    { action: updateCurrentUserProfile, name: "updateCurrentUserProfile" },
    { action: updatePlayerPhoto, name: "updatePlayerPhoto" },
    { action: updateClubBranding, name: "updateClubBranding" },
  ])("$name returns the upload size limit", async ({ action }) => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    const form = imageForm(2 * 1024 * 1024 + 1);
    form.set("name", "Nombre");

    await expect(action(form)).resolves.toEqual({
      success: false,
      error: "La imagen no puede superar 2 MB.",
    });
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "updateCurrentUserProfile",
      call: () => updateCurrentUserProfile(profileForm()),
      query: stubs.findUser,
      message: "No se pudo actualizar el perfil.",
    },
    {
      name: "updatePlayerPhoto",
      call: () => updatePlayerPhoto(imageForm()),
      query: stubs.findPlayer,
      message: "No se pudo subir la foto del jugador.",
    },
    {
      name: "createSeason",
      call: () => createSeason({ success: false }, seasonForm()),
      query: stubs.createSeason,
      message: "Error al crear temporada.",
    },
    {
      name: "updateClubBranding",
      call: () => updateClubBranding(imageForm()),
      query: stubs.findClub,
      message: "No se pudo actualizar el logo del club.",
    },
    {
      name: "clearClubBrandingLogo",
      call: clearClubBrandingLogo,
      query: stubs.findClub,
      message: "No se pudo quitar el logo del club.",
    },
  ])("$name returns a fixed response on database failure", async ({
    name,
    call,
    query,
    message,
  }) => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined);
    const error = new Error("Database unavailable");
    query.mockRejectedValueOnce(error);

    await expect(call()).resolves.toEqual({ success: false, error: message });
    expect(log).toHaveBeenCalledExactlyOnceWith(name, error);
  });
});
