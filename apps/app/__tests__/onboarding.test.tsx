import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import OnboardingPage from "@/app/onboarding/page";
import { createTeam } from "@/features/teams/actions/create-team";

const db = vi.hoisted(() => ({
  membership: { findFirst: vi.fn() },
  club: { findMany: vi.fn(), create: vi.fn() },
  formTemplate: { findUnique: vi.fn() },
}));

vi.mock("@repo/database", () => ({ database: db }));
vi.mock("@repo/database/bootstrap", () => ({
  ensureBaseFormTemplates: vi.fn(),
}));
vi.mock("@repo/auth/server", () => ({
  auth: async () => ({ user: { id: "staff" } }),
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentUserState: async () => ({ memberships: [] }),
}));

afterEach(cleanup);

it("renders club and first-team creation for an authenticated user without memberships", async () => {
  render(await OnboardingPage());
  expect(
    screen.getByRole("heading", { name: "Bienvenido a LoadZone" })
  ).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Nombre del club" })).toBeTruthy();
});

it("allows overlapping requests that both read zero memberships, then redirects a repeat", async () => {
  const clubs: { slug: string; coordinator: string; team: string }[] = [];
  db.membership.findFirst.mockImplementation(async () =>
    clubs.length ? { id: "membership" } : null
  );
  db.club.findMany.mockResolvedValue([]);
  db.formTemplate.findUnique.mockResolvedValue({ id: "template" });
  db.club.create.mockImplementation(async ({ data }) => {
    clubs.push({
      slug: data.slug,
      coordinator: data.memberships.create.userId,
      team: data.teams.create.name,
    });
  });
  const submit = (clubName: string) => {
    const form = new FormData();
    form.set("clubName", clubName);
    form.set("teamName", "First Team");
    return createTeam({ success: false }, form);
  };

  const redirects = await Promise.allSettled([
    submit("North Club"),
    submit("South Club"),
  ]);
  for (const result of redirects) {
    expect(result).toMatchObject({
      status: "rejected",
      reason: { digest: "NEXT_REDIRECT;replace;/;307;" },
    });
  }
  await expect(submit("Third Club")).rejects.toMatchObject({
    digest: "NEXT_REDIRECT;replace;/;307;",
  });
  for (const [args] of db.club.create.mock.calls) {
    expect(args).toMatchObject({
      data: {
        memberships: {
          create: { userId: "staff", role: "COORDINATOR", hasAllTeams: true },
        },
        teams: {
          create: {
            forms: {
              create: [
                { fillMoment: "PRE_SESSION" },
                { fillMoment: "POST_SESSION" },
              ],
            },
          },
        },
      },
    });
  }
  expect(clubs).toEqual([
    { slug: "north-club", coordinator: "staff", team: "First Team" },
    { slug: "south-club", coordinator: "staff", team: "First Team" },
  ]);
});
