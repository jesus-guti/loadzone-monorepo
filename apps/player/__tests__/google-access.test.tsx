import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { middleware } from "../middleware";

const LINK_TOKEN = "c123456789012345678901234";
const OTHER_LINK_TOKEN = "c987654321098765432109876";
const SECRET = "player-secret";
const ORIGIN = "https://player.example.test";

const state = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  linkedSubject: "google-ana",
  linkSearch: "",
  player: null as null | Record<string, unknown>,
}));

vi.mock("@repo/storage", () => ({}));

vi.mock("@repo/design-system/components/spinner", () => ({
  Spinner: () => null,
}));

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = state.jar.get(name);
        return value === undefined ? undefined : { name, value };
      },
    }),
  headers: () =>
    Promise.resolve(
      new Headers({
        cookie: [...state.jar].map((entry) => entry.join("=")).join("; "),
        "x-lz-link-search": state.linkSearch,
      })
    ),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@repo/database", () => ({
  database: {
    $queryRaw: (_sql: TemplateStringsArray, subject: string) =>
      Promise.resolve(
        subject === state.linkedSubject ? [{ token: LINK_TOKEN }] : []
      ),
    player: {
      findUnique: ({ where }: { where: { token: string } }) =>
        Promise.resolve(
          state.player?.token === where.token ? state.player : null
        ),
    },
  },
}));

vi.mock("../app/[token]/page", () => ({
  default: async ({ params }: { params: Promise<{ token: string }> }) =>
    `player page for ${(await params).token}`,
}));

async function configured(overrides: Record<string, string> = {}) {
  vi.resetModules();
  const env = {
    AUTH_GOOGLE_ID: "client",
    AUTH_GOOGLE_SECRET: "client-secret",
    NEXTAUTH_URL: ORIGIN,
    PLAYER_AUTH_SECRET: SECRET,
    ...overrides,
  };
  for (const [name, value] of Object.entries(env)) {
    vi.stubEnv(name, value);
  }
  return await import("../lib/player-auth");
}

async function signInAs(subject: string, secret = SECRET) {
  state.jar.set(
    "lz_player_session",
    await encode({
      secret,
      token: { sub: subject, email: "ana@example.test" },
    })
  );
}

async function connectPage(error?: string) {
  const { default: ConnectPage } = await import("../app/connect/page");
  return renderToStaticMarkup(
    await ConnectPage({ searchParams: Promise.resolve({ error }) })
  );
}

beforeEach(() => {
  state.jar.clear();
  state.linkedSubject = "google-ana";
  state.linkSearch = "";
  state.player = {
    id: "player-1",
    name: "Ana López",
    token: LINK_TOKEN,
    imageUrl: null,
    userId: null,
    googleIdentity: null,
    team: { name: "Atlético Norte", clubId: "club-1", club: { logoUrl: null } },
  };
  vi.unstubAllEnvs();
  vi.spyOn(console, "error").mockImplementation(vi.fn());
});

it("resolves a linked Google session to the player without any saved link", async () => {
  const { signedInPlayerToken } = await configured();
  await signInAs("google-ana");
  expect(await signedInPlayerToken()).toBe(LINK_TOKEN);
});

it("grants nothing to an unlinked Google account or a session signed by another app", async () => {
  const { signedInPlayerToken } = await configured();
  await signInAs("google-ana");
  expect(await signedInPlayerToken()).toBe(LINK_TOKEN);
  await signInAs("google-stranger");
  expect(await signedInPlayerToken()).toBeNull();
  await signInAs("google-ana", "staff-secret");
  expect(await signedInPlayerToken()).toBeNull();
});

it.each([
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "NEXTAUTH_URL",
  "PLAYER_AUTH_SECRET",
])("turns Google off when %s is empty", async (name) => {
  const { signedInPlayerToken } = await configured({ [name]: "" });
  await signInAs("google-ana");
  expect(await signedInPlayerToken()).toBeNull();

  const { GET } = await import("../app/api/auth/[...nextauth]/route");
  const response = await GET(new NextRequest(`${ORIGIN}/api/auth/providers`), {
    params: Promise.resolve({ nextauth: ["providers"] }),
  });
  expect(response.status).toBe(404);
  await expect(connectPage()).rejects.toThrow("not found");
});

it("only accepts Google accounts with a verified email", async () => {
  const { playerAuthOptions } = await configured();
  const signIn = playerAuthOptions?.callbacks?.signIn;
  const account = {
    provider: "google",
    providerAccountId: "google-ana",
    type: "oauth",
  } as const;
  const attempt = (email_verified: boolean) => {
    const profile = { sub: "google-ana", email_verified };
    return signIn?.({ user: { id: profile.sub }, account, profile });
  };
  expect(attempt(true)).toBe(true);
  expect(attempt(false)).toBe(false);
});

it("asks the invited player to confirm the exact player and Google account", async () => {
  await configured();
  await signInAs("google-new");
  state.jar.set("lz_player_token", LINK_TOKEN);
  const page = await connectPage();
  expect(page).toContain("Ana López");
  expect(page).toContain("Atlético Norte");
  expect(page).toContain("ana@example.test");
  expect(page).toContain("Sí, soy yo");
  expect(page).not.toContain(LINK_TOKEN);
});

it("offers no player to a Google account without an invitation", async () => {
  await configured();
  await signInAs("google-new");
  const page = await connectPage();
  expect(page).toContain("no tiene ninguna ficha activa vinculada");
  expect(page).not.toContain("Sí, soy yo");

  state.jar.set("lz_player_token", LINK_TOKEN);
  state.player = null;
  expect(await connectPage()).not.toContain("Sí, soy yo");
});

it("explains a failed Google round trip and lets the player retry", async () => {
  await configured();
  const page = await connectPage("OAuthCallback");
  expect(page).toContain("No se completó el acceso con Google");
  expect(page).toContain("Continuar con Google");
});

it("does not offer to link when the Google account already opens another player", async () => {
  await configured();
  await signInAs("google-ana");
  state.player = { ...state.player, name: "Alba", token: OTHER_LINK_TOKEN };
  state.jar.set("lz_player_token", OTHER_LINK_TOKEN);
  const page = await connectPage();
  expect(page).toContain("ya abre otra ficha");
  expect(page).toContain(`href="/${OTHER_LINK_TOKEN}"`);
  expect(page).not.toContain("Sí, soy yo");
});

it("does not offer to link a player that already has another account", async () => {
  await configured();
  await signInAs("google-new");
  state.jar.set("lz_player_token", LINK_TOKEN);
  for (const taken of [
    { googleIdentity: { playerId: "player-1" } },
    { userId: "user-1" },
  ]) {
    state.player = { ...state.player, ...taken };
    const page = await connectPage();
    expect(page).toContain("no es la cuenta vinculada a esta ficha");
    expect(page).not.toContain("Sí, soy yo");
  }
});

it("opens the player at the root for a linked session, even with a saved link", async () => {
  await configured();
  const { default: RootPage } = await import("../app/page");
  await signInAs("google-ana");
  state.jar.set("lz_player_token", OTHER_LINK_TOKEN);
  expect(
    JSON.stringify(await RootPage({ searchParams: Promise.resolve({}) }))
  ).toContain('"href":"/manifest.json"');
});

it("sends a saved link to the player and asks everyone else for one", async () => {
  await configured();
  const { default: RootPage } = await import("../app/page");
  const searchParams = Promise.resolve({});
  await signInAs("google-stranger");
  expect(JSON.stringify(await RootPage({ searchParams }))).toContain(
    "Abre LoadZone desde el enlace personal"
  );
  state.jar.set("lz_player_token", LINK_TOKEN);
  await expect(RootPage({ searchParams })).rejects.toThrow(
    `redirect /${LINK_TOKEN}`
  );
});

it("moves a personal link to the root only for that player's own session", async () => {
  await configured();
  const { default: TokenLayout } = await import("../app/[token]/layout");
  const visit = () =>
    TokenLayout({
      children: null,
      params: Promise.resolve({ token: LINK_TOKEN }),
    });
  await signInAs("google-ana");
  await expect(visit()).rejects.toThrow("redirect /");
  await signInAs("google-stranger");
  await expect(visit()).resolves.toBeTruthy();
});

it("keeps the reminder's day when a personal link moves to the root", async () => {
  await configured();
  const { default: TokenLayout } = await import("../app/[token]/layout");
  await signInAs("google-ana");
  state.linkSearch =
    middleware(
      new NextRequest(`${ORIGIN}/${LINK_TOKEN}?date=2026-12-22`)
    ).headers.get("x-middleware-request-x-lz-link-search") ?? "";

  await expect(
    TokenLayout({
      children: null,
      params: Promise.resolve({ token: LINK_TOKEN }),
    })
  ).rejects.toThrow("redirect /?date=2026-12-22");
});

it("serves cromo media for the Google session, not for the saved link", async () => {
  await configured();
  const { GET } = await import("../app/api/cromo-media/route");
  const request = () =>
    new NextRequest(`${ORIGIN}/api/cromo-media?kind=photo&session=1`, {
      headers: { cookie: `lz_player_token=${LINK_TOKEN}` },
    });
  expect((await GET(request())).status).toBe(401);
  await signInAs("google-ana");
  expect((await GET(request())).status).toBe(404);
});

it("saves the visited link and lets the connect page through", () => {
  const visit = (path: string) =>
    middleware(new NextRequest(`${ORIGIN}${path}`));

  expect(visit(`/${LINK_TOKEN}`).cookies.get("lz_player_token")?.value).toBe(
    LINK_TOKEN
  );
  expect(visit("/connect").headers.get("x-middleware-rewrite")).toBeNull();
  expect(visit("/other").headers.get("x-middleware-rewrite")).toBe(
    `${ORIGIN}/not-found`
  );
});
