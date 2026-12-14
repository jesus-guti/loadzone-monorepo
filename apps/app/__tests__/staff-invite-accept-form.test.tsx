import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SUBMIT_NEW = { name: "Crear cuenta y unirme" };
const SUBMIT_EXISTING = { name: "Unirme al club" };

const stubs = vi.hoisted(() => ({
  acceptClubStaffInvitation: vi.fn(),
  signIn: vi.fn(),
  getSession: vi.fn(),
  assign: vi.fn(),
}));

vi.mock("@/features/settings/actions/staff-invite-actions", () => ({
  acceptClubStaffInvitation: stubs.acceptClubStaffInvitation,
}));

vi.mock("@repo/auth/client", () => ({
  signIn: stubs.signIn,
  getSession: stubs.getSession,
}));

import { StaffInviteAcceptForm } from "@/features/settings/components/staff-invite-accept-form";

const SIGN_IN_WITH_NOTICE =
  "/sign-in?email=coach%40club.es&joined=Club+Atl%C3%A9tico";

beforeEach(() => {
  vi.stubGlobal("location", { ...window.location, assign: stubs.assign });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const stub of Object.values(stubs)) {
    stub.mockReset();
  }
});

function renderForm(existingUser = false) {
  render(
    <StaffInviteAcceptForm
      clubName="Club Atlético"
      email="coach@club.es"
      existingUser={existingUser}
      rawToken="raw-token"
    />
  );
}

function submitNewUser() {
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "una-clave-larga" },
  });
  fireEvent.click(screen.getByRole("button", SUBMIT_NEW));
}

describe("StaffInviteAcceptForm", () => {
  it("signs a new user in and opens the app after accepting", async () => {
    stubs.acceptClubStaffInvitation.mockResolvedValue({ success: true });
    stubs.signIn.mockResolvedValue({ ok: true, error: null });
    renderForm();
    submitNewUser();
    await waitFor(() => expect(stubs.assign).toHaveBeenCalledWith("/"));
    expect(stubs.signIn).toHaveBeenCalledWith("credentials", {
      email: "coach@club.es",
      password: "una-clave-larga",
      redirect: false,
    });
  });

  it("falls back to sign-in with the notice when automatic sign-in fails", async () => {
    stubs.acceptClubStaffInvitation.mockResolvedValue({ success: true });
    stubs.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    renderForm();
    submitNewUser();
    await waitFor(() =>
      expect(stubs.assign).toHaveBeenCalledWith(SIGN_IN_WITH_NOTICE)
    );
  });

  it("shows an error and re-enables the button when the action throws", async () => {
    stubs.acceptClubStaffInvitation.mockRejectedValue(new Error("network"));
    renderForm();
    submitNewUser();
    expect(await screen.findByRole("alert")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole("button", SUBMIT_NEW)).toHaveProperty(
        "disabled",
        false
      )
    );
    expect(stubs.assign).not.toHaveBeenCalled();
  });

  it("keeps showing the action error when it returns success false", async () => {
    stubs.acceptClubStaffInvitation.mockResolvedValue({
      success: false,
      error: "La invitación ha caducado.",
    });
    renderForm();
    submitNewUser();
    expect(await screen.findByText("La invitación ha caducado.")).toBeTruthy();
    expect(stubs.signIn).not.toHaveBeenCalled();
  });

  it("sends an existing user without a session to sign-in with the notice", async () => {
    stubs.acceptClubStaffInvitation.mockResolvedValue({ success: true });
    stubs.getSession.mockResolvedValue(null);
    renderForm(true);
    fireEvent.click(screen.getByRole("button", SUBMIT_EXISTING));
    await waitFor(() =>
      expect(stubs.assign).toHaveBeenCalledWith(SIGN_IN_WITH_NOTICE)
    );
  });

  it("opens the app for an existing user already signed in as the invitee", async () => {
    stubs.acceptClubStaffInvitation.mockResolvedValue({ success: true });
    stubs.getSession.mockResolvedValue({ user: { email: "Coach@Club.es" } });
    renderForm(true);
    fireEvent.click(screen.getByRole("button", SUBMIT_EXISTING));
    await waitFor(() => expect(stubs.assign).toHaveBeenCalledWith("/"));
  });
});
