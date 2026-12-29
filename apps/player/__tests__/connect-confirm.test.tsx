// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ConnectPage from "../app/connect/page";

const LINK_TOKEN = "c123456789012345678901234";

const state = vi.hoisted(() => ({
  identity: { subject: "", email: "" },
  linkable: true,
  linked: [] as unknown[],
  redirects: [] as string[],
}));

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => ({ value: LINK_TOKEN }) }),
}));

vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: (to: string) => {
    state.redirects.push(to);
  },
}));

vi.mock("@/lib/player-auth", () => ({
  playerAuthOptions: {},
  getGoogleIdentity: () => Promise.resolve(state.identity),
  signedInPlayerToken: () => Promise.resolve(null),
}));

vi.mock("@repo/database/player-google", () => ({
  linkPlayerGoogle: (_db: unknown, identity: unknown, invitation: unknown) => {
    state.linked.push({ identity, invitation });
    return Promise.resolve(state.linkable);
  },
}));

vi.mock("@repo/database", () => ({
  database: {
    player: {
      findUnique: () =>
        Promise.resolve({
          id: "player-1",
          name: "Ana López",
          token: LINK_TOKEN,
          userId: null,
          googleIdentity: null,
          team: { name: "Atlético Norte", clubId: "club-1" },
        }),
    },
  },
}));

async function confirmAfter(change: () => void) {
  render(await ConnectPage({ searchParams: Promise.resolve({}) }));
  change();
  await act(async () => {
    screen.getByRole("button", { name: "Sí, soy yo" }).click();
    await Promise.resolve();
  });
}

beforeEach(() => {
  state.identity = { subject: "google-ana", email: "ana@example.test" };
  state.linkable = true;
  state.linked = [];
  state.redirects = [];
});

afterEach(cleanup);

it("links the player and the Google account shown on the screen", async () => {
  await confirmAfter(vi.fn());
  expect(state.linked).toEqual([
    {
      identity: { subject: "google-ana", email: "ana@example.test" },
      invitation: {
        playerId: "player-1",
        clubId: "club-1",
        token: LINK_TOKEN,
      },
    },
  ]);
  expect(state.redirects).toEqual(["/"]);
});

it("links nothing when the Google account changed after the screen was shown", async () => {
  await confirmAfter(() => {
    state.identity = { subject: "google-leo", email: "leo@example.test" };
  });
  expect(state.linked).toEqual([]);
  expect(state.redirects).toEqual(["/connect?error=link"]);
});

it("reports a link that the database refused", async () => {
  await confirmAfter(() => {
    state.linkable = false;
  });
  expect(state.redirects).toEqual(["/connect?error=link"]);
});
