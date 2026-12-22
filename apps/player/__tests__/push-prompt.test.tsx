// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PushPrompt } from "../app/[token]/components/push-prompt";

vi.mock("@repo/design-system/components/button", () => ({ Button: "button" }));

const apiUrl = "https://api.example.com";
const endpoint = "https://push.example.com/device";
const token = "player-token";
const optOutConfirmation = "Recordatorios desactivados en este dispositivo";
const unsubscribeUrl = `${apiUrl}/api/push/unsubscribe`;
const unsubscribeRequest = {
  body: JSON.stringify({ token, endpoint }),
  headers: { "Content-Type": "application/json" },
  method: "POST",
};
const unsubscribe = vi.fn<PushSubscription["unsubscribe"]>();
const subscription = { endpoint, unsubscribe };
const getSubscription = vi.fn<() => Promise<typeof subscription | null>>();
const subscribe =
  vi.fn<
    () => Promise<typeof subscription & Pick<PushSubscription, "toJSON">>
  >();
const fetchMock = vi.fn<typeof fetch>();

function renderPrompt(
  uiMode: "subscribed" | "offer_opt_in" = "subscribed",
  vapidPublicKey = "dGVzdA"
) {
  render(
    <PushPrompt
      apiUrl={apiUrl}
      canOptOut={uiMode === "subscribed"}
      canSubscribe={uiMode === "offer_opt_in"}
      token={token}
      uiMode={uiMode}
      vapidPublicKey={vapidPublicKey}
    />
  );
}

async function clickOptOut() {
  fireEvent.click(await screen.findByRole("button", { name: "Desactivar" }));
}

describe("PushPrompt", () => {
  beforeEach(() => {
    getSubscription.mockReset().mockResolvedValue(subscription);
    subscribe.mockReset();
    unsubscribe.mockReset().mockResolvedValue(true);
    fetchMock
      .mockReset()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        ready: Promise.resolve({ pushManager: { getSubscription, subscribe } }),
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the unavailable state when the public key is empty", async () => {
    renderPrompt("offer_opt_in", "");

    expect(
      await screen.findByText("Notificaciones no disponibles")
    ).toBeTruthy();
    expect(getSubscription).not.toHaveBeenCalled();
  });

  it("uses the supplied public key to subscribe and sends the endpoint to the supplied API", async () => {
    getSubscription.mockResolvedValue(null);
    subscribe.mockResolvedValue({
      ...subscription,
      toJSON: () => ({ endpoint }),
    });
    vi.stubGlobal("Notification", {
      requestPermission: vi.fn().mockResolvedValue("granted"),
    });
    renderPrompt("offer_opt_in", "a2V5");

    fireEvent.click(await screen.findByRole("button", { name: "Activar" }));

    expect(await screen.findByText("Recordatorios activos")).toBeTruthy();
    expect(subscribe).toHaveBeenCalledWith({
      applicationServerKey: Uint8Array.of(107, 101, 121),
      userVisibleOnly: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(`${apiUrl}/api/push/subscribe`, {
      body: JSON.stringify({ token, endpoint }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
  });

  it("keeps opt-in available when permission lookup fails", async () => {
    getSubscription.mockResolvedValue(null);
    vi.stubGlobal("Notification", {
      requestPermission: vi.fn().mockRejectedValue(new Error("Unavailable")),
    });
    renderPrompt("offer_opt_in");
    fireEvent.click(await screen.findByRole("button", { name: "Activar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("activar");
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
  });

  it("keeps the subscription active and retryable when the server returns HTTP 500", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText("Recordatorios activos")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenLastCalledWith(
      unsubscribeUrl,
      unsubscribeRequest
    );
  });

  it("keeps the subscription active and retryable when the request rejects", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Offline"));
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("shows a retryable failure when the browser rejects after server success", async () => {
    unsubscribe.mockRejectedValueOnce(new Error("Browser unavailable"));
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(screen.queryByText(optOutConfirmation)).toBeNull();
    expect(fetchMock.mock.invocationCallOrder[0]).toBeLessThan(
      unsubscribe.mock.invocationCallOrder[0]
    );
  });

  it("shows a retryable failure when the browser returns false", async () => {
    unsubscribe.mockResolvedValueOnce(false);
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(screen.queryByText(optOutConfirmation)).toBeNull();
  });

  it("retries with the known endpoint when the browser subscription goes away", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Connection lost"));
    renderPrompt();
    await clickOptOut();
    await screen.findByRole("alert");
    getSubscription.mockResolvedValue(null);

    await clickOptOut();

    expect(await screen.findByText(optOutConfirmation)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      unsubscribeUrl,
      unsubscribeRequest
    );
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("can opt in again after retrying opt-out from a locally subscribed device", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    renderPrompt("offer_opt_in");
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(unsubscribe).not.toHaveBeenCalled();
    await clickOptOut();

    expect(await screen.findByText(optOutConfirmation)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("keeps opt-out available when the server reports a subscription with an unknown endpoint", async () => {
    getSubscription.mockResolvedValue(null);
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the server-derived subscribed UI after both steps succeed", async () => {
    renderPrompt();
    await clickOptOut();

    expect(await screen.findByText(optOutConfirmation)).toBeTruthy();
    expect(screen.queryByText("Recordatorios activos")).toBeNull();
    expect(screen.queryByRole("button", { name: "Desactivar" })).toBeNull();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenLastCalledWith(
      unsubscribeUrl,
      unsubscribeRequest
    );
  });
});
