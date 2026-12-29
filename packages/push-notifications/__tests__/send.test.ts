import { afterEach, beforeEach, expect, it, vi } from "vitest";
import webPush from "web-push";
import { sendPush } from "../send";

const deleteMany = vi.hoisted(() => vi.fn());
vi.mock("@repo/database", () => ({
  database: { pushSubscription: { deleteMany } },
}));

const vapid = {
  publicKey: "B".repeat(87),
  privateKey: "k".repeat(43),
  subject: "mailto:push@loadzone.test",
};
const message = {
  title: "Title",
  body: "Body",
  url: "/token",
  ttlSeconds: 3600,
};
const keys = {
  p256dh: "B".repeat(87),
  auth: "a".repeat(22),
};

function device(id: string, createdAt = new Date("2026-01-01T00:00:00Z")) {
  return {
    id,
    endpoint: `https://push.example/secret-${id}`,
    ...keys,
    createdAt,
  };
}

function rejection(status: number) {
  return new webPush.WebPushError("Rejected", status, {}, "", "");
}

const logged = vi.fn();

beforeEach(() => {
  deleteMany.mockReset();
  logged.mockReset();
  vi.spyOn(console, "error").mockImplementation(logged);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("counts each outcome and deletes only gone devices", async () => {
  const outcomes: Record<string, Error | null> = {
    ok: null,
    missing: rejection(404),
    gone: rejection(410),
    limited: rejection(429),
    broken: rejection(500),
    slow: rejection(408),
    offline: new Error(
      "connect failed for https://push.example/secret-offline"
    ),
  };
  vi.spyOn(webPush, "sendNotification").mockImplementation(({ endpoint }) => {
    const error = outcomes[endpoint.split("secret-")[1] ?? ""];
    return error
      ? Promise.reject(error)
      : Promise.resolve({ statusCode: 201, headers: {}, body: "" });
  });

  expect(
    await sendPush({
      vapid,
      message,
      subscriptions: Object.keys(outcomes).map((id) => device(id)),
    })
  ).toEqual({ sent: 1, failed: 4, uncertain: 3, settling: 0, expired: 2 });
  expect(deleteMany.mock.calls).toEqual([
    [{ where: { id: "missing" } }],
    [{ where: { id: "gone" } }],
  ]);
  expect(logged.mock.calls.map(([line]) => line)).toEqual([
    "Push delivery failed: subscription missing at push.example: status 404",
    "Push delivery failed: subscription gone at push.example: status 410",
    "Push delivery failed: subscription limited at push.example: status 429",
    "Push delivery failed: subscription broken at push.example: status 500",
    "Push delivery failed: subscription slow at push.example: status 408",
    "Push delivery failed: subscription offline at push.example: connect failed for [endpoint]",
  ]);
});

it("passes the message, keys, lifetime and urgency per call", async () => {
  const send = vi
    .spyOn(webPush, "sendNotification")
    .mockResolvedValue({ statusCode: 201, headers: {}, body: "" });

  await sendPush({ vapid, message, subscriptions: [device("ok")] });

  expect(send.mock.calls).toEqual([
    [
      { endpoint: "https://push.example/secret-ok", keys },
      '{"title":"Title","body":"Body","url":"/token"}',
      { vapidDetails: vapid, TTL: 3600, urgency: "high", timeout: 10_000 },
    ],
  ]);
});

it("keeps a device the provider does not know yet in its first minute", async () => {
  vi.spyOn(webPush, "sendNotification").mockRejectedValue(rejection(410));
  const age = (milliseconds: number) => new Date(Date.now() - milliseconds);

  expect(
    await sendPush({
      vapid,
      message,
      subscriptions: [device("new", age(5000)), device("old", age(61_000))],
    })
  ).toEqual({ sent: 0, failed: 1, uncertain: 0, settling: 1, expired: 1 });
  expect(deleteMany.mock.calls).toEqual([[{ where: { id: "old" } }]]);
  expect(logged).toHaveBeenCalledTimes(2);
});
