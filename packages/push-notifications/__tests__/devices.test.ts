import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webPush from "web-push";
import {
  pushSubscriptionSchema,
  registerPushDevice,
  removePushDevice,
  sendTestPush,
} from "../devices";

type Row = {
  id: string;
  playerId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: Date;
};
type PlayerRow = {
  id: string;
  token: string;
  isArchived: boolean;
  reminderConsentState: string;
};

const store = vi.hoisted(() => ({
  players: [] as PlayerRow[],
  devices: [] as Row[],
}));

vi.mock("@repo/database", () => {
  const matches = (row: object, where: object) =>
    Object.entries(where).every(([key, value]) =>
      Array.isArray(value?.in)
        ? value.in.includes(Reflect.get(row, key))
        : Reflect.get(row, key) === value
    );
  const database = {
    $transaction: (run: (tx: unknown) => unknown) => run(database),
    player: {
      findUnique: ({
        where,
        select,
      }: {
        where: object;
        select: { subscriptions?: { where: object } };
      }) => {
        const player = store.players.find((row) => matches(row, where));
        if (!player) {
          return null;
        }
        const filter = select.subscriptions?.where;
        return {
          ...player,
          dateOfBirth: null,
          ageBandOverride: null,
          team: {
            timezone: "Europe/Madrid",
            ageBandPolicy: null,
            reminderConsentPolicy: null,
            club: { ageBandPolicy: null },
          },
          subscriptions: store.devices.filter(
            (row) => row.playerId === player.id && matches(row, filter ?? {})
          ),
        };
      },
      update: ({ where, data }: { where: object; data: object }) => {
        for (const player of store.players) {
          if (matches(player, where)) {
            Object.assign(player, data);
          }
        }
      },
    },
    pushSubscription: {
      upsert: ({
        where,
        create,
        update,
      }: {
        where: { endpoint: string };
        create: Omit<Row, "id">;
        update: object;
      }) => {
        const existing = store.devices.find((row) => matches(row, where));
        if (existing) {
          Object.assign(existing, update);
          return;
        }
        store.devices.push({
          id: create.endpoint,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          ...create,
        });
      },
      deleteMany: ({ where }: { where: object }) => {
        store.devices = store.devices.filter((row) => !matches(row, where));
      },
      count: ({ where }: { where: object }) =>
        store.devices.filter((row) => matches(row, where)).length,
    },
  };
  return { database };
});

const keys = {
  p256dh: "B".repeat(87),
  auth: "a".repeat(22),
};
const PHONE = "https://fcm.googleapis.com/fcm/send/phone";
const TABLET = "https://web.push.apple.com/tablet";

function subscription(endpoint: string) {
  return { endpoint, keys };
}

function register(token: string, endpoint: string, replaces: string[] = []) {
  return registerPushDevice({
    token,
    subscription: subscription(endpoint),
    replaces,
  });
}

function endpointsOf(playerId: string) {
  return store.devices
    .filter((row) => row.playerId === playerId)
    .map((row) => row.endpoint);
}

function stateOf(playerId: string) {
  return store.players.find((row) => row.id === playerId)?.reminderConsentState;
}

beforeEach(() => {
  store.devices = [];
  store.players = ["ana", "bea"].map((id) => ({
    id,
    token: `token-${id}`,
    isArchived: false,
    reminderConsentState: "ELIGIBLE",
  }));
  vi.stubEnv("VAPID_PUBLIC_KEY", "B".repeat(87));
  vi.stubEnv("VAPID_PRIVATE_KEY", "k".repeat(43));
  vi.stubEnv("VAPID_SUBJECT", "push@loadzone.test");
  vi.spyOn(console, "error").mockImplementation(vi.fn());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("pushSubscriptionSchema", () => {
  it("accepts the browser's toJSON shape and drops extra keys", () => {
    expect(
      pushSubscriptionSchema.parse({
        endpoint: PHONE,
        expirationTime: null,
        keys,
      })
    ).toEqual({ endpoint: PHONE, keys });
  });

  it.each([
    "https://fcm.googleapis.com/fcm/send/a",
    "https://web.push.apple.com/a",
    "https://updates.push.services.mozilla.com/wpush/v2/a",
    "https://wns2-par02p.notify.windows.com/w/?token=a",
  ])("accepts the push service at %s", (endpoint) => {
    expect(pushSubscriptionSchema.safeParse({ endpoint, keys }).success).toBe(
      true
    );
  });

  it.each([
    {
      problem: "plain http",
      input: { endpoint: "http://fcm.googleapis.com/fcm/send/phone", keys },
    },
    {
      problem: "a host that is not a push service",
      input: { endpoint: "https://internal.example/hook", keys },
    },
    {
      problem: "a host that only ends like a push service",
      input: { endpoint: "https://evilfcm.googleapis.com.example/a", keys },
    },
    {
      problem: "a short p256dh",
      input: { endpoint: PHONE, keys: { ...keys, p256dh: "key" } },
    },
    {
      problem: "a long auth",
      input: { endpoint: PHONE, keys: { ...keys, auth: `${keys.auth}A` } },
    },
  ])("rejects $problem", ({ input }) => {
    expect(pushSubscriptionSchema.safeParse(input).success).toBe(false);
  });
});

describe("registerPushDevice", () => {
  it("lists every device of a Player and opts the Player in", async () => {
    expect(await register("token-ana", PHONE)).toBe(true);
    expect(await register("token-ana", TABLET)).toBe(true);
    expect(endpointsOf("ana")).toEqual([PHONE, TABLET]);
    expect(stateOf("ana")).toBe("OPTED_IN");
  });

  it("moves a shared phone to the last Player who enabled it", async () => {
    await register("token-ana", PHONE);
    await register("token-bea", PHONE);
    expect(endpointsOf("ana")).toEqual([]);
    expect(endpointsOf("bea")).toEqual([PHONE]);
  });

  it("replaces only an own previous endpoint", async () => {
    await register("token-ana", PHONE);
    await register("token-bea", TABLET);
    await register("token-ana", "https://push.example/new", [TABLET]);
    expect(endpointsOf("bea")).toEqual([TABLET]);
    await register("token-ana", "https://push.example/newer", [PHONE]);
    expect(endpointsOf("ana")).toEqual([
      "https://push.example/new",
      "https://push.example/newer",
    ]);
  });

  it("keeps the device when it replaces itself", async () => {
    await register("token-ana", PHONE);
    await register("token-ana", PHONE, [PHONE]);
    expect(endpointsOf("ana")).toEqual([PHONE]);
  });

  it.each([
    { who: "an unknown token", token: "token-nobody", change: {} },
    {
      who: "an archived Player",
      token: "token-ana",
      change: { isArchived: true },
    },
    {
      who: "a blocked Player",
      token: "token-ana",
      change: { reminderConsentState: "GUARDIAN_BLOCKED" },
    },
  ])("refuses $who", async ({ token, change }) => {
    Object.assign(store.players[0] ?? {}, change);
    expect(await register(token, PHONE)).toBe(false);
    expect(store.devices).toEqual([]);
  });
});

describe("removePushDevice", () => {
  it("opts out only once the last device is gone", async () => {
    await register("token-ana", PHONE);
    await register("token-ana", TABLET);
    await removePushDevice({ token: "token-ana", endpoint: PHONE });
    expect(endpointsOf("ana")).toEqual([TABLET]);
    expect(stateOf("ana")).toBe("OPTED_IN");
    await removePushDevice({ token: "token-ana", endpoint: TABLET });
    expect(endpointsOf("ana")).toEqual([]);
    expect(stateOf("ana")).toBe("OPTED_OUT");
  });

  it("leaves another Player's device and an eligible state alone", async () => {
    await register("token-bea", PHONE);
    await removePushDevice({ token: "token-ana", endpoint: PHONE });
    expect(endpointsOf("bea")).toEqual([PHONE]);
    expect(stateOf("ana")).toBe("ELIGIBLE");
  });

  it("fails for an unknown Player", async () => {
    await expect(
      removePushDevice({ token: "token-nobody", endpoint: PHONE })
    ).rejects.toThrow("player not found");
  });
});

describe("sendTestPush", () => {
  function accept() {
    return vi
      .spyOn(webPush, "sendNotification")
      .mockResolvedValue({ statusCode: 201, headers: {}, body: "" });
  }

  it("sends only to the asked device", async () => {
    await register("token-ana", PHONE);
    await register("token-ana", TABLET);
    const send = accept();
    expect(await sendTestPush({ token: "token-ana", endpoint: TABLET })).toBe(
      "sent"
    );
    expect(
      send.mock.calls.map(([target, payload, options]) => ({
        endpoint: target.endpoint,
        payload,
        ttl: options?.TTL,
      }))
    ).toEqual([
      {
        endpoint: TABLET,
        payload:
          '{"title":"Notificaciones activadas","body":"Así te llegarán los avisos de LoadZone.","url":"/token-ana"}',
        ttl: 300,
      },
    ]);
  });

  it("reports gone for a device that is not this Player's", async () => {
    await register("token-bea", PHONE);
    const send = accept();
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "gone"
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("reports gone and forgets a device the provider dropped", async () => {
    await register("token-ana", PHONE);
    vi.spyOn(webPush, "sendNotification").mockRejectedValue(
      new webPush.WebPushError("Gone", 410, {}, "", "")
    );
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "gone"
    );
  });

  it("keeps a device the provider does not know yet", async () => {
    await register("token-ana", PHONE);
    Object.assign(store.devices[0] ?? {}, { createdAt: new Date() });
    vi.spyOn(webPush, "sendNotification").mockRejectedValue(
      new webPush.WebPushError("Gone", 410, {}, "", "")
    );
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "settling"
    );
    expect(endpointsOf("ana")).toEqual([PHONE]);
  });

  it("reports failed when the provider rejects", async () => {
    await register("token-ana", PHONE);
    vi.spyOn(webPush, "sendNotification").mockRejectedValue(
      new webPush.WebPushError("Rejected", 429, {}, "", "")
    );
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "failed"
    );
  });

  it("does not send to an opted-out Player", async () => {
    await register("token-ana", PHONE);
    Object.assign(store.players[0] ?? {}, {
      reminderConsentState: "OPTED_OUT",
    });
    const send = accept();
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "failed"
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("does not send without VAPID keys", async () => {
    await register("token-ana", PHONE);
    vi.stubEnv("VAPID_PRIVATE_KEY", undefined);
    const send = accept();
    expect(await sendTestPush({ token: "token-ana", endpoint: PHONE })).toBe(
      "failed"
    );
    expect(send).not.toHaveBeenCalled();
  });
});
