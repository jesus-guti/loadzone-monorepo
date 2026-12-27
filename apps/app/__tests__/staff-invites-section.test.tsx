import { toast } from "@repo/design-system/components/sonner";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const COPY_LINK_BUTTON_NAME = /Copiar enlace/;

const stubs = vi.hoisted(() => ({
  issueClubStaffInvitation: vi.fn(),
  resendClubStaffInvitation: vi.fn(),
  cancelClubStaffInvitation: vi.fn(),
}));

vi.mock("@repo/design-system/components/sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/settings/actions/staff-invite-actions", () => ({
  issueClubStaffInvitation: stubs.issueClubStaffInvitation,
  resendClubStaffInvitation: stubs.resendClubStaffInvitation,
  cancelClubStaffInvitation: stubs.cancelClubStaffInvitation,
}));

import { StaffInvitesSection } from "@/features/settings/components/staff-invites-section";
import { UI_FEEDBACK_TIMEOUT_MS } from "@/lib/durations";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  stubs.issueClubStaffInvitation.mockReset();
  stubs.resendClubStaffInvitation.mockReset();
});

describe("StaffInvitesSection accept URL", () => {
  it("shows a copyable accept URL after issue", async () => {
    stubs.issueClubStaffInvitation.mockResolvedValue({
      success: true,
      acceptUrl: "https://app.test/invite/secret-token",
    });
    render(
      <StaffInvitesSection canInvite clubId="club_a" pendingInvites={[]} />
    );
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "coach@club.es" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar invitación" }));
    const field = await screen.findByLabelText("Enlace de aceptación");
    expect(field).toHaveProperty(
      "value",
      "https://app.test/invite/secret-token"
    );
    expect(
      screen.getByRole("button", { name: COPY_LINK_BUTTON_NAME })
    ).toBeTruthy();
  });

  it("keeps the email and allows a retry after the invite request rejects", async () => {
    stubs.issueClubStaffInvitation
      .mockRejectedValueOnce(new Error("Request failed"))
      .mockResolvedValueOnce({ success: true });
    render(
      <StaffInvitesSection canInvite clubId="club_a" pendingInvites={[]} />
    );
    const email = screen.getByLabelText("Email");
    const button = screen.getByRole("button", { name: "Enviar invitación" });
    fireEvent.change(email, { target: { value: "coach@club.es" } });

    await act(async () => {
      fireEvent.click(button);
    });
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "No se pudo enviar la invitación."
    );
    expect(email).toHaveProperty("value", "coach@club.es");
    expect(button).toHaveProperty("disabled", false);

    await act(async () => {
      fireEvent.click(button);
    });
    expect(stubs.issueClubStaffInvitation).toHaveBeenCalledTimes(2);
    expect(email).toHaveProperty("value", "");
  });

  it("replaces the accept URL after resend", async () => {
    stubs.resendClubStaffInvitation.mockResolvedValue({
      success: true,
      acceptUrl: "https://app.test/invite/rotated",
    });
    render(
      <StaffInvitesSection
        canInvite
        clubId="club_a"
        pendingInvites={[
          {
            id: "inv_1",
            email: "coach@club.es",
            role: "STAFF",
            expiresAt: "2026-09-07T00:00:00.000Z",
          },
        ]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Reenviar" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Enlace de aceptación")).toHaveProperty(
        "value",
        "https://app.test/invite/rotated"
      );
    });
  });
});

describe("StaffInvitesSection copy feedback", () => {
  async function showAcceptUrl() {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    stubs.issueClubStaffInvitation.mockResolvedValue({
      success: true,
      acceptUrl: "https://app.test/invite/new-token",
    });
    const view = render(
      <StaffInvitesSection canInvite clubId="club_a" pendingInvites={[]} />
    );
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "coach@club.es" },
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Enviar invitación" })
      );
    });
    const button = screen.getByRole("button", { name: COPY_LINK_BUTTON_NAME });
    return { ...view, button, writeText };
  }

  it("keeps the confirmation visible for a full delay after the latest copy", async () => {
    const { button, writeText } = await showAcceptUrl();
    await act(async () => {
      fireEvent.click(button);
    });
    const halfway = UI_FEEDBACK_TIMEOUT_MS / 2;
    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    expect(button.querySelector(".text-brand")).not.toBeNull();

    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    expect(button.querySelector(".text-brand")).toBeNull();
  });

  it("cancels the feedback timer on unmount", async () => {
    const { button, unmount } = await showAcceptUrl();
    await act(async () => {
      fireEvent.click(button);
    });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
