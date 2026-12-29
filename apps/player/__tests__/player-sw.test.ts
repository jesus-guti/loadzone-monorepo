import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(
  resolve(import.meta.dirname, "../public/sw.js"),
  "utf8"
);
const origin = "https://player.example.com";

function loadWorker(openUrls: string[] = []) {
  const listeners = new Map<string, (event: unknown) => void>();
  const windows = openUrls.map((url) => ({
    url,
    focus: vi.fn(),
    navigate: vi.fn(async () => null),
  }));
  const showNotification = vi.fn();
  const openWindow = vi.fn(async () => null);
  runInNewContext(source, {
    URL,
    self: {
      addEventListener: (type: string, listener: (event: unknown) => void) =>
        listeners.set(type, listener),
      location: new URL(origin),
      registration: { showNotification },
      clients: { matchAll: async () => windows, openWindow },
    },
  });

  async function dispatch(type: string, event: object) {
    const work: Promise<unknown>[] = [];
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise: Promise<unknown>) => work.push(promise),
    });
    await Promise.all(work);
  }

  function click(url: string) {
    return dispatch("notificationclick", {
      notification: { data: { url }, close: vi.fn() },
    });
  }

  return { dispatch, click, windows, showNotification, openWindow };
}

describe("player service worker notifications", () => {
  it("shows the pushed title, body and link", async () => {
    const worker = loadWorker();

    await worker.dispatch("push", {
      data: {
        json: () => ({
          title: "Notificaciones activadas",
          body: "Así te llegarán los avisos de LoadZone.",
          url: "/player-token",
        }),
      },
    });

    expect(worker.showNotification).toHaveBeenCalledWith(
      "Notificaciones activadas",
      expect.objectContaining({
        body: "Así te llegarán los avisos de LoadZone.",
        data: { url: "/player-token" },
      })
    );
  });

  it("opens the notification link when the player page is closed", async () => {
    const worker = loadWorker([`${origin}/another-token`]);

    await worker.click("/player-token");

    expect(worker.openWindow).toHaveBeenCalledWith(
      "https://player.example.com/player-token"
    );
    expect(worker.windows[0]?.focus).not.toHaveBeenCalled();
  });

  it("focuses the window that already shows the link", async () => {
    const worker = loadWorker([`${origin}/player-token?date=2026-12-22`]);

    await worker.click("/player-token");

    expect(worker.windows[0]?.focus).toHaveBeenCalledOnce();
    expect(worker.openWindow).not.toHaveBeenCalled();
  });

  it.each([
    { shown: "?date=2026-12-21", moves: 1 },
    { shown: "?date=2026-12-22", moves: 0 },
    { shown: "", moves: 0 },
  ])("shows the reminder's day over a window on '$shown'", async ({
    shown,
    moves,
  }) => {
    const worker = loadWorker([`${origin}/player-token${shown}`]);

    await worker.click("/player-token?date=2026-12-22");

    expect(worker.windows[0]?.navigate).toHaveBeenCalledTimes(moves);
    expect(worker.windows[0]?.focus).toHaveBeenCalledOnce();
    expect(worker.openWindow).not.toHaveBeenCalled();
  });
});
