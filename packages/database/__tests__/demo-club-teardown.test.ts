import { describe, expect, it } from "vitest";
import {
  DEMO_CLUB_NAME,
  DEMO_CLUB_SLUG,
  DEMO_USER_EMAIL,
} from "../scripts/demo-club/constants";
import {
  type DemoClubRow,
  type DemoUserRow,
  runTeardown,
  TEARDOWN_STEPS,
  TeardownRefusedError,
  type TeardownStore,
  type UserFootprint,
} from "../scripts/demo-club/teardown-core";

const DEMO: DemoClubRow = {
  id: "club-demo",
  name: DEMO_CLUB_NAME,
  slug: DEMO_CLUB_SLUG,
};
const COORDINATOR: DemoUserRow = {
  id: "user-demo",
  email: DEMO_USER_EMAIL,
  platformRole: "USER",
};

type Fake = {
  store: TeardownStore;
  calls: string[];
};

function fakeStore(input: {
  club: DemoClubRow | null;
  clubUsers?: DemoUserRow[];
  byEmail?: DemoUserRow | null;
  footprints?: Record<string, UserFootprint>;
}): Fake {
  const calls: string[] = [];
  const footprints = input.footprints ?? {};
  let clubDeleted = false;
  const store: TeardownStore = {
    findClubBySlug: async (slug) => {
      calls.push(`findClub:${slug}`);
      return input.club;
    },
    listClubUsers: async (clubId) => {
      calls.push(`listUsers:${clubId}`);
      return input.clubUsers ?? [];
    },
    findUserByEmail: async () => input.byEmail ?? null,
    userFootprint: async (userId) => {
      const found = footprints[userId] ?? {
        membershipClubIds: [DEMO.id],
        hasPlayerProfile: false,
      };
      // Deleting the club cascades its memberships away.
      return clubDeleted
        ? {
            ...found,
            membershipClubIds: found.membershipClubIds.filter(
              (id) => id !== DEMO.id
            ),
          }
        : found;
    },
    countStep: async (step, clubId) => {
      calls.push(`count:${step}:${clubId}`);
      return 1;
    },
    deleteStep: async (step, clubId) => {
      calls.push(`delete:${step}:${clubId}`);
      return 1;
    },
    deleteClub: async (club) => {
      calls.push(`deleteClub:${club.id}`);
      clubDeleted = true;
      return 1;
    },
    deleteUser: async (userId) => {
      calls.push(`deleteUser:${userId}`);
    },
  };
  return { store, calls };
}

const WRITES = /^(delete|deleteClub|deleteUser)/;

describe("runTeardown", () => {
  it("refuses a club whose slug matches but whose name does not", async () => {
    const { store, calls } = fakeStore({
      club: { id: "club-real", name: "Real Madrid CF", slug: DEMO_CLUB_SLUG },
      clubUsers: [COORDINATOR],
    });
    await expect(
      runTeardown(store, { email: DEMO_USER_EMAIL, dryRun: false })
    ).rejects.toBeInstanceOf(TeardownRefusedError);
    expect(calls.filter((call) => WRITES.test(call))).toEqual([]);
    expect(calls.some((call) => call.startsWith("count"))).toBe(false);
    expect(calls.some((call) => call.startsWith("listUsers"))).toBe(false);
  });

  it("does nothing when there is no demo club and no orphan user", async () => {
    const { store, calls } = fakeStore({ club: null });
    const report = await runTeardown(store, {
      email: DEMO_USER_EMAIL,
      dryRun: false,
    });
    expect(report.club).toBeNull();
    expect(calls.filter((call) => WRITES.test(call))).toEqual([]);
  });

  it("dry run counts but writes nothing", async () => {
    const { store, calls } = fakeStore({
      club: DEMO,
      clubUsers: [COORDINATOR],
    });
    const report = await runTeardown(store, {
      email: DEMO_USER_EMAIL,
      dryRun: true,
    });
    expect(report.dryRun).toBe(true);
    expect(Object.keys(report.counts)).toEqual([...TEARDOWN_STEPS]);
    expect(calls.filter((call) => WRITES.test(call))).toEqual([]);
  });

  it("deletes leaf tables first, the club next, then the user, all scoped to the demo club", async () => {
    const { store, calls } = fakeStore({
      club: DEMO,
      clubUsers: [COORDINATOR],
    });
    const report = await runTeardown(store, {
      email: DEMO_USER_EMAIL,
      dryRun: false,
    });
    const writes = calls.filter((call) => WRITES.test(call));
    expect(writes).toEqual([
      ...TEARDOWN_STEPS.map((step) => `delete:${step}:${DEMO.id}`),
      `deleteClub:${DEMO.id}`,
      `deleteUser:${COORDINATOR.id}`,
    ]);
    expect(report.deletedClub).toBe(true);
    expect(report.deletedUsers).toEqual([DEMO_USER_EMAIL]);
    expect(calls.filter((call) => call.startsWith("listUsers"))).toEqual([
      `listUsers:${DEMO.id}`,
    ]);
  });

  it("deletes membership and form data before the tables they point to", () => {
    const at = (step: (typeof TEARDOWN_STEPS)[number]) =>
      TEARDOWN_STEPS.indexOf(step);
    expect(at("formAnswer")).toBeLessThan(at("formSubmission"));
    expect(at("formSubmission")).toBeLessThan(at("player"));
    expect(at("matchSubstitution")).toBeLessThan(at("matchLineup"));
    expect(at("matchLineup")).toBeLessThan(at("teamSession"));
    expect(at("injury")).toBeLessThan(at("player"));
    expect(at("player")).toBeLessThan(at("team"));
    expect(at("membershipTeam")).toBeLessThan(at("membership"));
  });

  it("keeps a user who also belongs to another club", async () => {
    const { store, calls } = fakeStore({
      club: DEMO,
      clubUsers: [COORDINATOR],
      footprints: {
        [COORDINATOR.id]: {
          membershipClubIds: [DEMO.id, "club-other"],
          hasPlayerProfile: false,
        },
      },
    });
    const report = await runTeardown(store, {
      email: DEMO_USER_EMAIL,
      dryRun: false,
    });
    expect(report.usersKept).toEqual([
      { email: DEMO_USER_EMAIL, reason: "member of another club" },
    ]);
    expect(calls.some((call) => call.startsWith("deleteUser"))).toBe(false);
  });

  it("never deletes a platform operator", async () => {
    const operator: DemoUserRow = {
      ...COORDINATOR,
      platformRole: "SUPER_ADMIN",
    };
    const { store, calls } = fakeStore({ club: DEMO, clubUsers: [operator] });
    await runTeardown(store, { email: DEMO_USER_EMAIL, dryRun: false });
    expect(calls.some((call) => call.startsWith("deleteUser"))).toBe(false);
  });

  it("cleans a demo user left without a club by an earlier failed run", async () => {
    const { store, calls } = fakeStore({
      club: null,
      byEmail: COORDINATOR,
      footprints: {
        [COORDINATOR.id]: { membershipClubIds: [], hasPlayerProfile: false },
      },
    });
    const report = await runTeardown(store, {
      email: DEMO_USER_EMAIL,
      dryRun: false,
    });
    expect(report.deletedUsers).toEqual([DEMO_USER_EMAIL]);
    expect(calls.some((call) => call.startsWith("delete:"))).toBe(false);
  });

  it("leaves an unrelated user with the same email who has memberships elsewhere", async () => {
    const { store, calls } = fakeStore({
      club: null,
      byEmail: COORDINATOR,
      footprints: {
        [COORDINATOR.id]: {
          membershipClubIds: ["club-other"],
          hasPlayerProfile: false,
        },
      },
    });
    await runTeardown(store, { email: DEMO_USER_EMAIL, dryRun: false });
    expect(calls.some((call) => call.startsWith("deleteUser"))).toBe(false);
  });
});
