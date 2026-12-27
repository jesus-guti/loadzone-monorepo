import { expect, it, vi } from "vitest";
import type { Prisma } from "../generated/client";

const admin = {
  id: "existing-admin",
  email: "fixture@example.test",
  name: "Old Admin",
  passwordHash: "old-hash",
  platformRole: "USER",
};
const team = {
  id: "existing-team",
  name: "Fixture Team",
  category: "Old Category",
};
const db = {
  user: {
    upsert: vi.fn(async ({ update }: Prisma.UserUpsertArgs) =>
      Object.assign(admin, update)
    ),
  },
  club: { findFirst: async () => ({ id: "existing-club", slug: "club-demo" }) },
  membership: { upsert: async () => ({ id: "existing-membership" }) },
  team: {
    upsert: vi.fn(async ({ update }: Prisma.TeamUpsertArgs) =>
      Object.assign(team, update)
    ),
  },
  membershipTeam: { upsert: vi.fn() },
  formTemplate: { findUnique: async () => null },
  season: { upsert: async () => ({ name: "Fixture Season" }) },
  $disconnect: vi.fn(),
};

vi.mock("dotenv", () => ({ config: vi.fn() }));
vi.mock("@prisma/adapter-neon", () => ({ PrismaNeon: class {} }));
vi.mock("../generated/client", () => ({
  PrismaClient: class {
    user = db.user;
    club = db.club;
    membership = db.membership;
    team = db.team;
    membershipTeam = db.membershipTeam;
    formTemplate = db.formTemplate;
    season = db.season;
    $disconnect = db.$disconnect;
  },
}));
vi.mock("../bootstrap/base-form-templates", () => ({
  ensureBaseFormTemplatesWithDb: vi.fn(),
}));
vi.mock("bcryptjs", () => ({
  hash: async (password: string) => `hashed:${password}`,
}));

it("updates the matching admin and team on a bootstrap repeat", async ({
  onTestFinished,
}) => {
  onTestFinished(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  vi.spyOn(console, "log").mockImplementation(vi.fn());
  vi.stubEnv("BOOTSTRAP_ADMIN_EMAIL", "fixture@example.test");
  vi.stubEnv("BOOTSTRAP_ADMIN_PASSWORD", "fixture-password");
  vi.stubEnv("BOOTSTRAP_ADMIN_NAME", "Updated Admin");
  vi.stubEnv("BOOTSTRAP_CLUB_NAME", "Club Demo");
  vi.stubEnv("BOOTSTRAP_TEAM_NAME", "Fixture Team");
  vi.stubEnv("BOOTSTRAP_TEAM_CATEGORY", "Updated Category");
  vi.stubEnv("BOOTSTRAP_CREATE_SAMPLE_PLAYER", "false");

  await import("../scripts/bootstrap");

  expect(db.user.upsert.mock.calls[0]?.[0].where).toEqual({
    email: admin.email,
  });
  expect(db.team.upsert.mock.calls[0]?.[0].where).toEqual({
    clubId_name: { clubId: "existing-club", name: team.name },
  });
  expect(admin).toMatchObject({
    id: "existing-admin",
    name: "Updated Admin",
    passwordHash: "hashed:fixture-password",
    platformRole: "SUPER_ADMIN",
  });
  expect(team).toEqual({
    id: "existing-team",
    name: "Fixture Team",
    category: "Updated Category",
  });
});
