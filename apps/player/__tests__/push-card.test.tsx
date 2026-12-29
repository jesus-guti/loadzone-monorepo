// @vitest-environment jsdom

import type { TestPushResult } from "@repo/push-notifications";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionPage } from "../app/[token]/components/session-page";
import type { PlayerPush } from "../app/[token]/lib/push-device";

const actions = vi.hoisted(() => ({
  registerDevice: vi.fn<(input: unknown) => Promise<boolean>>(),
  removeDevice: vi.fn<(input: unknown) => Promise<void>>(),
  testDevice: vi.fn<(input: unknown) => Promise<TestPushResult>>(),
}));

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));

vi.mock("../app/[token]/actions/push-device", () => actions);
vi.mock("next/navigation", () => ({
  usePathname: () => "/player-token",
  useRouter: () => router,
}));
vi.mock("@repo/streak-cromo", () => ({ StreakCromo: () => null }));
vi.mock("../app/[token]/components/racha-sheet", () => ({
  RachaSheet: () => null,
}));
vi.mock("../app/[token]/components/pain-alert-form", () => ({
  PainAlertForm: () => null,
}));
vi.mock("../app/[token]/components/post-session-form", () => ({
  PostSessionForm: () => null,
}));
vi.mock("../app/[token]/components/pre-session-form", () => ({
  PreSessionForm: () => null,
}));

const token = "player-token";
const storageKey = "loadzone:push:player-token";
const oldEndpoint = "https://push.example.com/old";
const newEndpoint = "https://push.example.com/new";
const otherEndpoint = "https://push.example.com/other-device";
const keys = { p256dh: "p256dh-key", auth: "auth-key" };

const browser: {
  permission: NotificationPermission;
  subscription: ReturnType<typeof subscriptionFor> | null;
} = { permission: "default", subscription: null };

const unsubscribe = vi.fn(async () => {
  browser.subscription = null;
  return true;
});

function subscriptionFor(endpoint: string) {
  return {
    endpoint,
    options: { applicationServerKey: Uint8Array.of(107, 101, 121).buffer },
    unsubscribe,
    toJSON: () => ({ endpoint, keys }),
  };
}

const requestPermission = vi.fn<() => Promise<NotificationPermission>>();
const getSubscription = vi.fn(async () => browser.subscription);
const subscribe = vi.fn(async (_options: PushSubscriptionOptionsInit) => {
  browser.subscription = subscriptionFor(newEndpoint);
  return browser.subscription;
});

const props: Omit<ComponentProps<typeof SessionPage>, "push"> = {
  token,
  playerName: "Ana",
  teamName: "Equipo",
  currentStreak: 1,
  playingPosition: null,
  shirtNumber: null,
  teammateStreaks: [],
  selectedDate: "2026-12-22",
  selectedEntry: null,
  selectedSession: null,
  preTemplate: null,
  postTemplate: null,
  ageBand: "INDEPENDENT",
  parentalSupervisionActive: false,
  rachaWeekDays: [],
  rachaWeekSessionCount: 0,
  todayCivil: "2026-12-23",
  graceNote: null,
};

function push(
  endpoints: string[] = [],
  offer: PlayerPush["offer"] = "player"
): PlayerPush {
  return { publicKey: "a2V5", offer, endpoints };
}

function show(value: PlayerPush | null = push()) {
  return render(<SessionPage {...props} push={value} />);
}

function alreadyOn() {
  browser.permission = "granted";
  browser.subscription = subscriptionFor(oldEndpoint);
}

async function click(name: string) {
  fireEvent.click(await screen.findByRole("button", { name }));
}

function cardIsAboveTheForms(title: string) {
  const order = screen
    .getByText(title)
    .compareDocumentPosition(screen.getByRole("tablist"));
  return order === Node.DOCUMENT_POSITION_FOLLOWING;
}

beforeEach(() => {
  browser.permission = "default";
  browser.subscription = null;
  requestPermission.mockReset().mockImplementation(async () => {
    browser.permission = "granted";
    return "granted";
  });
  router.refresh.mockClear();
  getSubscription.mockClear();
  subscribe.mockClear();
  unsubscribe.mockClear();
  actions.registerDevice.mockReset().mockResolvedValue(true);
  actions.removeDevice.mockReset().mockResolvedValue(undefined);
  actions.testDevice.mockReset().mockResolvedValue("sent");
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    get permission() {
      return browser.permission;
    },
    requestPermission,
  });
  vi.stubGlobal("navigator", {
    userAgent: "Mozilla/5.0 (Linux; Android 15)",
    serviceWorker: {
      ready: Promise.resolve({
        pushManager: { getSubscription, subscribe },
      }),
    },
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("notification card", () => {
  it("offers Activar on a second device while another one is on", async () => {
    show(push([otherEndpoint]));

    expect(await screen.findByText("Activa las notificaciones")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
    expect(screen.queryByText("Notificaciones activas")).toBeNull();
    expect(cardIsAboveTheForms("Activa las notificaciones")).toBe(true);
  });

  it("moves out of the way for good after Ahora no", async () => {
    const view = show();

    await click("Ahora no");

    expect(cardIsAboveTheForms("Activa las notificaciones")).toBe(false);
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ahora no" })).toBeNull();

    view.unmount();
    show();

    expect(await screen.findByText("Activa las notificaciones")).toBeTruthy();
    expect(cardIsAboveTheForms("Activa las notificaciones")).toBe(false);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("asks for permission before anything else on the tap", async () => {
    requestPermission.mockReturnValue(
      new Promise<NotificationPermission>(vi.fn())
    );
    show();
    const button = await screen.findByRole("button", { name: "Activar" });

    fireEvent.click(button);

    expect(requestPermission).toHaveBeenCalledOnce();
    expect(getSubscription).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.textContent).toBe("Activando…");
  });

  it("registers this device and sends a test", async () => {
    show();

    await click("Activar");

    expect(
      await screen.findByText("Prueba enviada. Te llegará en unos segundos.")
    ).toBeTruthy();
    expect(screen.getByText("Notificaciones activas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Desactivar" })).toBeTruthy();
    expect(subscribe).toHaveBeenCalledWith({
      applicationServerKey: Uint8Array.of(107, 101, 121),
      userVisibleOnly: true,
    });
    expect(actions.registerDevice).toHaveBeenCalledWith({
      token,
      subscription: { endpoint: newEndpoint, keys },
      replaces: [],
    });
    expect(actions.testDevice).toHaveBeenCalledWith({
      token,
      endpoint: newEndpoint,
    });
    expect(localStorage.getItem(storageKey)).toBe(newEndpoint);
  });

  it.each([
    ["refuses", () => actions.registerDevice.mockResolvedValue(false)],
    [
      "fails",
      () => actions.registerDevice.mockRejectedValue(new Error("Offline")),
    ],
  ])("never shows active when the server %s the registration", async (_name, arrange) => {
    const error = vi.spyOn(console, "error").mockImplementation(vi.fn());
    arrange();
    const view = show();

    await click("Activar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudieron activar. Inténtalo de nuevo."
    );
    expect(screen.queryByText("Notificaciones activas")).toBeNull();
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
    expect(actions.testDevice).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();

    view.unmount();
    show();

    expect(await screen.findByText("Activa las notificaciones")).toBeTruthy();
    expect(screen.queryByText("Notificaciones activas")).toBeNull();
  });

  it("reports a service worker that never becomes active", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, "error").mockImplementation(vi.fn());
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Linux; Android 15)",
      serviceWorker: { ready: new Promise(vi.fn()) },
    });
    show();

    await click("Activar");
    await vi.advanceTimersByTimeAsync(20_000);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudieron activar. Inténtalo de nuevo."
    );
    expect(
      screen.getByRole("button", { name: "Activar" }).hasAttribute("disabled")
    ).toBe(false);
  });

  it("recovers a lost device in one tap", async () => {
    browser.permission = "granted";
    localStorage.setItem(storageKey, oldEndpoint);
    show(push([oldEndpoint]));
    const title = "Este dispositivo ya no recibe notificaciones";
    expect(await screen.findByText(title)).toBeTruthy();
    expect(cardIsAboveTheForms(title)).toBe(true);

    await click("Reactivar");

    expect(await screen.findByRole("status")).toBeTruthy();
    expect(cardIsAboveTheForms("Notificaciones activas")).toBe(true);
    expect(actions.registerDevice).toHaveBeenCalledWith({
      token,
      subscription: { endpoint: newEndpoint, keys },
      replaces: [oldEndpoint],
    });
  });

  it("still replaces the lost row when the first try fails", async () => {
    vi.spyOn(console, "error").mockImplementation(vi.fn());
    browser.permission = "granted";
    localStorage.setItem(storageKey, oldEndpoint);
    actions.registerDevice.mockRejectedValueOnce(new Error("Offline"));
    show(push([oldEndpoint]));

    await click("Reactivar");
    expect(await screen.findByRole("alert")).toBeTruthy();
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Reactivar" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
    await click("Reactivar");

    expect(await screen.findByText("Notificaciones activas")).toBeTruthy();
    expect(actions.registerDevice).toHaveBeenLastCalledWith({
      token,
      subscription: { endpoint: newEndpoint, keys },
      replaces: [newEndpoint, oldEndpoint],
    });
  });

  it("believes the server when it drops a device enabled on this page", async () => {
    const view = show();
    await click("Activar");
    expect(await screen.findByText("Notificaciones activas")).toBeTruthy();

    view.rerender(<SessionPage {...props} push={push()} />);

    expect(
      await screen.findByText("Este dispositivo ya no recibe notificaciones")
    ).toBeTruthy();
  });

  it("asks the server again when the player comes back", async () => {
    show();
    await screen.findByText("Activa las notificaciones");
    expect(router.refresh).not.toHaveBeenCalled();

    fireEvent(document, new Event("visibilitychange"));

    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["Notificaciones bloqueadas", "denied"],
    ["Este dispositivo ya no recibe notificaciones", "granted"],
  ] as const)("lets the player put away: %s", async (title, permission) => {
    browser.permission = permission;
    localStorage.setItem(storageKey, oldEndpoint);
    show(push([oldEndpoint]));
    expect(await screen.findByText(title)).toBeTruthy();
    expect(cardIsAboveTheForms(title)).toBe(true);

    await click("Ahora no");

    const next = permission === "denied" ? title : "Activa las notificaciones";
    expect(cardIsAboveTheForms(next)).toBe(false);
    expect(screen.queryByRole("button", { name: "Ahora no" })).toBeNull();
  });

  it("replaces the endpoint of a subscription the server no longer lists", async () => {
    alreadyOn();
    show(push());

    await click("Activar");

    expect(await screen.findByText("Notificaciones activas")).toBeTruthy();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(actions.registerDevice).toHaveBeenCalledWith({
      token,
      subscription: { endpoint: newEndpoint, keys },
      replaces: [oldEndpoint],
    });
  });

  it("notices a permission granted again when the player comes back", async () => {
    browser.permission = "denied";
    localStorage.setItem(storageKey, oldEndpoint);
    show(push([oldEndpoint]));
    expect(await screen.findByText("Notificaciones bloqueadas")).toBeTruthy();
    expect(cardIsAboveTheForms("Notificaciones bloqueadas")).toBe(true);
    expect(
      screen.getByText(
        "Permítelas en los ajustes del sitio de tu navegador y vuelve aquí."
      )
    ).toBeTruthy();
    expect(getSubscription).not.toHaveBeenCalled();

    alreadyOn();
    fireEvent(document, new Event("visibilitychange"));

    expect(await screen.findByText("Notificaciones activas")).toBeTruthy();
  });

  it.each([
    [
      ["settling", "settling", "sent"],
      "Prueba enviada. Te llegará en unos segundos.",
    ],
    [["settling"], "No se pudo enviar la prueba. Inténtalo de nuevo."],
  ] as const)("keeps a new device on while the provider catches up: %j", async (answers, outcome) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    actions.testDevice.mockResolvedValue("settling");
    for (const result of answers) {
      actions.testDevice.mockResolvedValueOnce(result);
    }
    show();

    await click("Activar");
    expect(await screen.findByText("Enviando una prueba…")).toBeTruthy();
    expect(screen.getByText("Notificaciones activas")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(14_000);

    expect(await screen.findByText(outcome)).toBeTruthy();
    expect(screen.getByText("Notificaciones activas")).toBeTruthy();
  });

  it("offers Reactivar when the test finds the device gone", async () => {
    alreadyOn();
    actions.testDevice.mockResolvedValue("gone");
    show(push([oldEndpoint]));

    await click("Enviar prueba");

    expect(
      await screen.findByRole("button", { name: "Reactivar" })
    ).toBeTruthy();
    expect(screen.queryByText("Notificaciones activas")).toBeNull();
  });

  it("reports a test that could not be sent", async () => {
    alreadyOn();
    actions.testDevice.mockResolvedValue("failed");
    show(push([oldEndpoint]));

    await click("Enviar prueba");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudo enviar la prueba. Inténtalo de nuevo."
    );
    expect(screen.getByText("Notificaciones activas")).toBeTruthy();
  });

  it("keeps a failed opt-out retryable", async () => {
    vi.spyOn(console, "error").mockImplementation(vi.fn());
    alreadyOn();
    actions.removeDevice.mockRejectedValueOnce(new Error("Offline"));
    show(push([oldEndpoint]));

    await click("Desactivar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No se pudieron desactivar. Inténtalo de nuevo."
    );
    expect(screen.getByText("Notificaciones activas")).toBeTruthy();

    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Desactivar" })
          .hasAttribute("disabled")
      ).toBe(false)
    );
    await click("Desactivar");

    expect(await screen.findByText("Activa las notificaciones")).toBeTruthy();
    expect(actions.removeDevice).toHaveBeenLastCalledWith({
      token,
      endpoint: oldEndpoint,
    });
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Ahora no" })).toBeNull();
  });

  it.each([
    ["blocked", "No están disponibles para este jugador en este momento."],
    [
      "needs_guardian",
      "Cuando el tutor haya dado su consentimiento, un adulto podrá activarlas en este dispositivo.",
    ],
  ] as const)("shows no buttons when the offer is %s", async (offer, body) => {
    show(push([], offer));

    expect(await screen.findByText(body)).toBeTruthy();
    expect(
      screen.getByText("Notificaciones gestionadas por el club")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activar" })).toBeNull();
  });

  it("tells the adult who can turn them on", async () => {
    show(push([], "adult"));

    expect(
      await screen.findByText(
        "Con el consentimiento del tutor, un adulto puede activarlas en este dispositivo."
      )
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activar" })).toBeTruthy();
  });

  it.each([
    ["an iPhone", { userAgent: "Mozilla/5.0 (iPhone)" }],
    ["an iPad", { userAgent: "Mozilla/5.0 (Macintosh)", maxTouchPoints: 5 }],
  ])("asks %s in Safari to use the Home Screen", async (_name, device) => {
    vi.stubGlobal("navigator", device);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    show();

    expect(
      await screen.findByText("Notificaciones en tu iPhone o iPad")
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activar" })).toBeNull();
  });

  it("says when the browser cannot receive notifications", async () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 9)" });
    show();

    expect(
      await screen.findByText("Este navegador no admite notificaciones")
    ).toBeTruthy();
  });

  it("shows nothing when push is not configured", async () => {
    show(null);
    await Promise.resolve();

    expect(screen.queryByText("Activa las notificaciones")).toBeNull();
    expect(getSubscription).not.toHaveBeenCalled();
  });
});
