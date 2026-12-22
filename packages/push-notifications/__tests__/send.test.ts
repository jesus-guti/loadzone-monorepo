import { afterEach, expect, it, vi } from "vitest";
import webPush from "web-push";
import { sendPushToPlayer } from "../send";

const subscriptions = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@repo/database", () => ({
  database: { pushSubscription: subscriptions },
}));
vi.mock("../keys", () => ({
  keys: () => ({
    VAPID_PUBLIC_KEY: "public",
    VAPID_PRIVATE_KEY: "private",
    VAPID_SUBJECT: "test@example.com",
  }),
}));

afterEach(() => vi.restoreAllMocks());

it("distinguishes a timeout from an explicit rejection across devices", async () => {
  vi.spyOn(webPush, "setVapidDetails").mockReturnValue(undefined);
  const send = vi
    .spyOn(webPush, "sendNotification")
    .mockResolvedValueOnce({ statusCode: 201, headers: {}, body: "" })
    .mockRejectedValueOnce(
      new webPush.WebPushError("Rejected", 429, {}, "", "limited")
    )
    .mockRejectedValueOnce(new Error("Socket timeout"));
  subscriptions.findMany.mockResolvedValue(
    ["ok", "limited", "unknown"].map((endpoint) => ({ endpoint }))
  );
  expect(
    await sendPushToPlayer("player", { title: "Test", body: "Test" })
  ).toEqual({
    sent: 1,
    failed: 2,
    uncertain: 1,
  });
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ endpoint: "unknown" }),
    expect.any(String),
    { timeout: expect.any(Number) }
  );
});
