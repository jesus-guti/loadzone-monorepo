/**
 * Teardown core. It talks to the database only through `TeardownStore`, so the
 * safety rules (marker check, scoping, user eligibility, order) are testable
 * without a database. The Prisma-backed store lives in `teardown-store.ts`.
 */
import { DEMO_CLUB_NAME, DEMO_CLUB_SLUG } from "./constants";

/** Leaf tables first, club last. Every step is scoped to the demo club id. */
export const TEARDOWN_STEPS = [
  "aiSuggestion",
  "checkInAnswer",
  "formAnswer",
  "formSubmission",
  "dailyEntry",
  "playerDailyStats",
  "excusedAbsence",
  "careAlertDispatch",
  "pushSubscription",
  "pushDispatch",
  "matchSubstitution",
  "matchLineupPlayer",
  "matchLineup",
  "sessionAttendance",
  "teamSessionPlayer",
  "sessionExercise",
  "formAssignment",
  "checkInQuestionnaire",
  "painAlert",
  "injuryBodyRegion",
  "injury",
  "teamSession",
  "player",
  "season",
  "membershipTeam",
  "team",
  "membershipExerciseFavorite",
  "exercise",
  "formQuestion",
  "formTemplate",
  "staffInvitation",
  "membership",
] as const;

export type TeardownStep = (typeof TEARDOWN_STEPS)[number];

export type DemoClubRow = {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
};

export type DemoUserRow = {
  readonly id: string;
  readonly email: string;
  readonly platformRole: "USER" | "SUPER_ADMIN";
};

export type UserFootprint = {
  readonly membershipClubIds: readonly string[];
  readonly hasPlayerProfile: boolean;
};

export type TeardownStore = {
  findClubBySlug(slug: string): Promise<DemoClubRow | null>;
  /** Users holding a membership in this club. Never reads other clubs. */
  listClubUsers(clubId: string): Promise<DemoUserRow[]>;
  findUserByEmail(email: string): Promise<DemoUserRow | null>;
  userFootprint(userId: string): Promise<UserFootprint>;
  countStep(step: TeardownStep, clubId: string): Promise<number>;
  deleteStep(step: TeardownStep, clubId: string): Promise<number>;
  /** Deletes only when id, slug and name all match the marker. */
  deleteClub(club: DemoClubRow): Promise<number>;
  deleteUser(userId: string): Promise<void>;
};

export class TeardownRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeardownRefusedError";
  }
}

export function isDemoClub(club: DemoClubRow): boolean {
  return club.slug === DEMO_CLUB_SLUG && club.name === DEMO_CLUB_NAME;
}

export type TeardownPlan = {
  readonly club: DemoClubRow | null;
  readonly counts: Readonly<Record<string, number>>;
  readonly usersToDelete: readonly DemoUserRow[];
  readonly usersKept: readonly { email: string; reason: string }[];
};

export type TeardownReport = TeardownPlan & {
  readonly dryRun: boolean;
  readonly deletedClub: boolean;
  readonly deletedUsers: readonly string[];
};

/** A user may go only if nothing outside the demo club depends on them. */
async function judgeUser(
  store: TeardownStore,
  user: DemoUserRow,
  clubId: string | null
): Promise<string | null> {
  if (user.platformRole !== "USER") {
    return "platform operator";
  }
  const footprint = await store.userFootprint(user.id);
  if (footprint.hasPlayerProfile) {
    return "linked to a player";
  }
  const elsewhere = footprint.membershipClubIds.filter((id) => id !== clubId);
  if (elsewhere.length > 0) {
    return "member of another club";
  }
  return null;
}

export async function planTeardown(
  store: TeardownStore,
  input: { readonly email: string }
): Promise<TeardownPlan> {
  const club = await store.findClubBySlug(DEMO_CLUB_SLUG);
  if (club && !isDemoClub(club)) {
    throw new TeardownRefusedError(
      `Refusing: the club with slug "${DEMO_CLUB_SLUG}" is not named "${DEMO_CLUB_NAME}". Nothing was touched.`
    );
  }

  const counts: Record<string, number> = {};
  const candidates = new Map<string, DemoUserRow>();
  if (club) {
    for (const step of TEARDOWN_STEPS) {
      counts[step] = await store.countStep(step, club.id);
    }
    for (const user of await store.listClubUsers(club.id)) {
      candidates.set(user.id, user);
    }
  }
  // A failed earlier run can leave the demo user with no club. Only that user.
  const byEmail = await store.findUserByEmail(input.email);
  if (byEmail) {
    candidates.set(byEmail.id, byEmail);
  }

  const usersToDelete: DemoUserRow[] = [];
  const usersKept: { email: string; reason: string }[] = [];
  for (const user of candidates.values()) {
    const reason = await judgeUser(store, user, club?.id ?? null);
    if (reason) {
      usersKept.push({ email: user.email, reason });
    } else {
      usersToDelete.push(user);
    }
  }
  return { club, counts, usersToDelete, usersKept };
}

export async function runTeardown(
  store: TeardownStore,
  input: { readonly email: string; readonly dryRun: boolean }
): Promise<TeardownReport> {
  const plan = await planTeardown(store, { email: input.email });
  if (input.dryRun) {
    return { ...plan, dryRun: true, deletedClub: false, deletedUsers: [] };
  }

  let deletedClub = false;
  if (plan.club) {
    for (const step of TEARDOWN_STEPS) {
      await store.deleteStep(step, plan.club.id);
    }
    deletedClub = (await store.deleteClub(plan.club)) > 0;
  }

  const deletedUsers: string[] = [];
  for (const user of plan.usersToDelete) {
    // Re-check right before deleting: the club's memberships are gone now.
    if ((await judgeUser(store, user, null)) === null) {
      await store.deleteUser(user.id);
      deletedUsers.push(user.email);
    }
  }
  return { ...plan, dryRun: false, deletedClub, deletedUsers };
}
