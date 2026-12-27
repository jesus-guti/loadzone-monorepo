import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as send } from "../app/api/push/send/route";
import { POST as subscribe } from "../app/api/push/subscribe/route";
import { POST as unsubscribe } from "../app/api/push/unsubscribe/route";

const stubs = vi.hoisted(() => ({
  sendPushToTeam: vi.fn().mockResolvedValue({ sent: 1 }),
  sendPushToPlayer: vi.fn(),
  subscribePush: vi.fn(),
  unsubscribePush: vi.fn().mockResolvedValue(1),
  playerUpdate: vi.fn(),
}));

vi.mock("@repo/push-notifications", () => ({
  sendPushToTeam: stubs.sendPushToTeam,
  sendPushToPlayer: stubs.sendPushToPlayer,
  subscribePush: stubs.subscribePush,
  unsubscribePush: stubs.unsubscribePush,
}));

vi.mock("@repo/auth/server", () => ({
  currentUser: async () => ({
    memberships: [{ clubId: "club-1", hasAllTeams: true }],
  }),
}));

const tx = vi.hoisted(() => ({
  player: {
    findUnique: async () => ({
      id: "player-1",
      dateOfBirth: new Date("2000-01-01T12:00:00Z"),
      ageBandOverride: null,
      reminderConsentState: "ELIGIBLE",
      team: {
        timezone: "Europe/Madrid",
        ageBandPolicy: null,
        reminderConsentPolicy: null,
        club: { ageBandPolicy: null },
      },
    }),
    update: stubs.playerUpdate,
  },
}));

vi.mock("@repo/database", () => ({
  database: {
    team: { findUnique: async () => ({ clubId: "club-1" }) },
    $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
  },
}));

const endpoint = "https://push.example/endpoint";
const credentials = { token: "player-token", endpoint };
const routes = [
  {
    name: "send",
    post: send,
    payload: {
      target: "team",
      targetId: "team-1",
      title: "Title",
      body: "Body",
    },
    effect: stubs.sendPushToTeam,
    args: ["team-1", { title: "Title", body: "Body" }],
    response: { sent: 1 },
  },
  {
    name: "subscribe",
    post: subscribe,
    payload: { ...credentials, p256dh: "key", auth: "auth" },
    effect: stubs.subscribePush,
    args: [tx, { playerId: "player-1", endpoint, p256dh: "key", auth: "auth" }],
    response: { success: true },
  },
  {
    name: "unsubscribe",
    post: unsubscribe,
    payload: credentials,
    effect: stubs.unsubscribePush,
    args: [tx, { playerId: "player-1", endpoint }],
    response: { success: true },
  },
];

describe.each(routes)("POST /api/push/$name JSON boundary", (route) => {
  function request(body: string) {
    return new Request(`http://localhost/api/push/${route.name}`, {
      method: "POST",
      body,
    });
  }

  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["malformed JSON", "{"],
    ["invalid payload shape", "{}"],
  ])("returns 400 for %s without mutations", async (_, body) => {
    const response = await route.post(request(body));
    expect(response.status).toBe(400);
    for (const effect of Object.values(stubs)) {
      expect(effect).not.toHaveBeenCalled();
    }
  });

  it("processes a valid request", async () => {
    const response = await route.post(request(JSON.stringify(route.payload)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(route.response);
    expect(route.effect).toHaveBeenCalledExactlyOnceWith(...route.args);
  });
});
