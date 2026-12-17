import type { PrismaClient } from "../../generated/client";
import { DEMO_CLUB_NAME, DEMO_CLUB_SLUG } from "./constants";
import type {
  DemoClubRow,
  DemoUserRow,
  TeardownStep,
  TeardownStore,
} from "./teardown-core";

type Counter = {
  count: (clubId: string) => Promise<number>;
  remove: (clubId: string) => Promise<number>;
};

/**
 * Prisma drops `undefined` filters, so `{ clubId: undefined }` would match
 * every row. Refuse anything but a real id before building a `where`.
 */
function requireClubId(clubId: unknown): string {
  if (typeof clubId !== "string" || clubId.trim().length === 0) {
    throw new Error("Refusing to build an unscoped query: missing club id");
  }
  return clubId;
}

/** Pairs a model's count and deleteMany under one club-scoped `where`. */
function scoped<W>(
  model: {
    count: (args: { where: W }) => Promise<number>;
    deleteMany: (args: { where: W }) => Promise<{ count: number }>;
  },
  where: (clubId: string) => W
): Counter {
  return {
    count: (clubId) => model.count({ where: where(requireClubId(clubId)) }),
    remove: async (clubId) =>
      (await model.deleteMany({ where: where(requireClubId(clubId)) })).count,
  };
}

function stepTable(db: PrismaClient): Record<TeardownStep, Counter> {
  return {
    aiSuggestion: scoped(db.aiSuggestion, (clubId) => ({
      OR: [{ player: { team: { clubId } } }, { teamSession: { clubId } }],
    })),
    checkInAnswer: scoped(db.checkInAnswer, (clubId) => ({
      dailyEntry: { player: { team: { clubId } } },
    })),
    formAnswer: scoped(db.formAnswer, (clubId) => ({
      submission: { player: { team: { clubId } } },
    })),
    formSubmission: scoped(db.formSubmission, (clubId) => ({
      player: { team: { clubId } },
    })),
    dailyEntry: scoped(db.dailyEntry, (clubId) => ({
      player: { team: { clubId } },
    })),
    playerDailyStats: scoped(db.playerDailyStats, (clubId) => ({
      player: { team: { clubId } },
    })),
    excusedAbsence: scoped(db.excusedAbsence, (clubId) => ({
      player: { team: { clubId } },
    })),
    careAlertDispatch: scoped(db.careAlertDispatch, (clubId) => ({
      player: { team: { clubId } },
    })),
    pushSubscription: scoped(db.pushSubscription, (clubId) => ({
      player: { team: { clubId } },
    })),
    pushDispatch: scoped(db.pushDispatch, (clubId) => ({
      teamSession: { clubId },
    })),
    matchSubstitution: scoped(db.matchSubstitution, (clubId) => ({
      lineup: { teamSession: { clubId } },
    })),
    matchLineupPlayer: scoped(db.matchLineupPlayer, (clubId) => ({
      lineup: { teamSession: { clubId } },
    })),
    matchLineup: scoped(db.matchLineup, (clubId) => ({
      teamSession: { clubId },
    })),
    sessionAttendance: scoped(db.sessionAttendance, (clubId) => ({
      teamSession: { clubId },
    })),
    teamSessionPlayer: scoped(db.teamSessionPlayer, (clubId) => ({
      teamSession: { clubId },
    })),
    sessionExercise: scoped(db.sessionExercise, (clubId) => ({
      teamSession: { clubId },
    })),
    formAssignment: scoped(db.formAssignment, (clubId) => ({
      OR: [
        { team: { clubId } },
        { teamSession: { clubId } },
        { template: { clubId } },
      ],
    })),
    // Cascades to its Versions and their items.
    checkInQuestionnaire: scoped(db.checkInQuestionnaire, (clubId) => ({
      team: { clubId },
    })),
    painAlert: scoped(db.painAlert, (clubId) => ({ team: { clubId } })),
    injuryBodyRegion: scoped(db.injuryBodyRegion, (clubId) => ({
      injury: { team: { clubId } },
    })),
    injury: scoped(db.injury, (clubId) => ({ team: { clubId } })),
    teamSession: scoped(db.teamSession, (clubId) => ({ clubId })),
    player: scoped(db.player, (clubId) => ({ team: { clubId } })),
    season: scoped(db.season, (clubId) => ({ team: { clubId } })),
    membershipTeam: scoped(db.membershipTeam, (clubId) => ({
      team: { clubId },
    })),
    team: scoped(db.team, (clubId) => ({ clubId })),
    membershipExerciseFavorite: scoped(
      db.membershipExerciseFavorite,
      (clubId) => ({ membership: { clubId } })
    ),
    exercise: scoped(db.exercise, (clubId) => ({ clubId })),
    formQuestion: scoped(db.formQuestion, (clubId) => ({
      template: { clubId },
    })),
    formTemplate: scoped(db.formTemplate, (clubId) => ({ clubId })),
    staffInvitation: scoped(db.staffInvitation, (clubId) => ({ clubId })),
    membership: scoped(db.membership, (clubId) => ({ clubId })),
  };
}

export function prismaTeardownStore(db: PrismaClient): TeardownStore {
  const steps = stepTable(db);
  return {
    findClubBySlug: (slug): Promise<DemoClubRow | null> =>
      db.club.findUnique({
        where: { slug },
        select: { id: true, name: true, slug: true },
      }),
    listClubUsers: async (clubId): Promise<DemoUserRow[]> => {
      const rows = await db.membership.findMany({
        where: { clubId },
        select: {
          user: { select: { id: true, email: true, platformRole: true } },
        },
      });
      return rows.map((row) => row.user);
    },
    findUserByEmail: (email): Promise<DemoUserRow | null> =>
      db.user.findUnique({
        where: { email },
        select: { id: true, email: true, platformRole: true },
      }),
    userFootprint: async (userId) => {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          memberships: { select: { clubId: true } },
          playerProfile: { select: { id: true } },
        },
      });
      return {
        membershipClubIds: user?.memberships.map((row) => row.clubId) ?? [],
        hasPlayerProfile: Boolean(user?.playerProfile),
      };
    },
    countStep: (step, clubId) => steps[step].count(clubId),
    deleteStep: (step, clubId) => steps[step].remove(clubId),
    deleteClub: async (club) =>
      (
        await db.club.deleteMany({
          where: {
            id: club.id,
            slug: DEMO_CLUB_SLUG,
            name: DEMO_CLUB_NAME,
          },
        })
      ).count,
    deleteUser: async (userId) => {
      if (typeof userId !== "string" || userId.trim().length === 0) {
        throw new Error("Refusing to delete a user without an id");
      }
      await db.user.deleteMany({ where: { id: userId } });
    },
  };
}
