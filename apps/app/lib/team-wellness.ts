import { database, type PlayerStatus, type RiskLevel } from "@repo/database";
import {
  type LoadedVersion,
  loadQuestionnaireVersion,
} from "@repo/database/check-in-questionnaire-store";
import { mapInjuryRowsToIntervals } from "@repo/database/injury-status";
import {
  civilDateToUtcMidnight,
  effectiveCurrentStreak,
  isInjuryActiveOnDay,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import { resolveStorageUrl } from "@repo/storage/shared";
import { resolveTeamTimeZone } from "@/lib/team-timezone";
import {
  defaultColumns,
  type WellnessColumn,
  type WellnessValue,
  wellnessColumns,
} from "./wellness-columns";

export type TeamWellnessPlayer = {
  id: string;
  imageUrl: string | null;
  name: string;
  status: PlayerStatus;
  currentStreak: number;
  /** Official Injury active on evaluated civil day D (Team.timezone). */
  injuryExemptOnEvaluatedDay: boolean;
  entries: Array<{
    /** Civil UTC ISO date (`YYYY-MM-DDTHH:mm:ss.sssZ`). Plain string for RSC client props. */
    answers?: Record<string, WellnessValue>;
    date: string;
    recovery: number | null;
    energy: number | null;
    soreness: number | null;
    sleepHours: number | null;
    sleepQuality: number | null;
    rpe: number | null;
    duration: number | null;
    preFilledAt: string | null;
    postFilledAt: string | null;
    physioAlert: boolean;
  }>;
  stats: Array<{
    riskLevel: RiskLevel | null;
    acwr: number | null;
  }>;
};

export type TeamWellnessSummary = {
  recoveryAverage: number | null;
  energyAverage: number | null;
  sorenessAverage: number | null;
  preCompletedCount: number;
  postCompletedCount: number;
  alertCount: number;
  pendingCount: number;
};

export type TeamWellnessWorkspaceData = {
  team: {
    id: string;
    name: string;
    logoUrl: string | null;
  };
  activeSeason: {
    id: string;
    name: string;
  } | null;
  columns: WellnessColumn[];
  players: TeamWellnessPlayer[];
  summary: TeamWellnessSummary;
  todayLabel: string;
  evaluatedDate: string;
};

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const total = values.reduce((sum: number, value: number) => sum + value, 0);
  return total / values.length;
}

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (value == null || value === "") {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

function toIsoRequired(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return new Date(0).toISOString();
  }
  return date.toISOString();
}

function civilYmdFromLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function resolveEvaluatedCivil(
  evaluatedDateInput: Date | null | undefined,
  timeZone: string
): string {
  if (evaluatedDateInput) {
    // Cookie / filter builds a local midnight from YYYY-MM-DD; recover that civil day.
    return civilYmdFromLocalDate(evaluatedDateInput);
  }
  return toCivilDateString(new Date(), timeZone);
}

export async function getTeamWellnessWorkspaceData(
  teamId: string,
  seasonId?: string | null,
  evaluatedDateInput?: Date | null
): Promise<TeamWellnessWorkspaceData | null> {
  const teamForClock = await database.team.findUnique({
    where: { id: teamId },
    select: { timezone: true },
  });

  if (!teamForClock) {
    return null;
  }

  const timeZone = resolveTeamTimeZone(teamForClock.timezone);
  const evaluatedCivil = resolveEvaluatedCivil(evaluatedDateInput, timeZone);
  const today = civilDateToUtcMidnight(evaluatedCivil);

  const team = await database.team.findUnique({
    where: {
      id: teamId,
    },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      checkInQuestionnaire: { select: { liveVersionId: true } },
      seasons: {
        where: seasonId
          ? { id: seasonId }
          : {
              startDate: { lte: today },
              endDate: { gte: today },
            },
        orderBy: {
          startDate: "desc",
        },
        take: 1,
        select: { id: true, name: true },
      },
    },
  });

  if (!team) {
    return null;
  }

  const activeSeason =
    team.seasons[0] ??
    (seasonId
      ? null
      : await database.season.findFirst({
          where: {
            teamId: team.id,
            startDate: { lte: today },
            endDate: { gte: today },
          },
          orderBy: {
            startDate: "desc",
          },
          select: { id: true, name: true },
        })) ??
    null;

  const [rawPlayers, injuries] = await Promise.all([
    database.player.findMany({
      where: { teamId: team.id, isArchived: false },
      select: {
        id: true,
        imageUrl: true,
        name: true,
        status: true,
        currentStreak: true,
        streakSeasonId: true,
        entries: {
          where: activeSeason
            ? { seasonId: activeSeason.id, date: today }
            : { date: today },
          orderBy: { date: "desc" },
          take: 1,
          select: {
            questionnaireVersionId: true,
            answers: { select: { itemId: true, value: true } },
            date: true,
            recovery: true,
            energy: true,
            soreness: true,
            sleepHours: true,
            sleepQuality: true,
            rpe: true,
            duration: true,
            preFilledAt: true,
            postFilledAt: true,
            physioAlert: true,
          },
        },
        stats: {
          where: activeSeason ? { seasonId: activeSeason.id } : undefined,
          orderBy: { date: "desc" },
          take: 1,
          select: {
            riskLevel: true,
            acwr: true,
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    database.injury.findMany({
      where: {
        teamId: team.id,
        deletedAt: null,
        startDate: { lte: today },
        OR: [{ endDate: null }, { endDate: { gte: today } }],
      },
      select: {
        playerId: true,
        startDate: true,
        endDate: true,
      },
    }),
  ]);

  const intervalsByPlayerId = new Map<
    string,
    ReturnType<typeof mapInjuryRowsToIntervals>
  >();
  for (const injury of injuries) {
    const mapped = mapInjuryRowsToIntervals([injury]);
    const existing = intervalsByPlayerId.get(injury.playerId) ?? [];
    intervalsByPlayerId.set(injury.playerId, [...existing, ...mapped]);
  }

  const versionIds = new Set(
    rawPlayers.flatMap((player) =>
      player.entries.map((entry) => entry.questionnaireVersionId)
    )
  );
  if (!versionIds.size) {
    versionIds.add(team.checkInQuestionnaire?.liveVersionId ?? null);
  }
  const versions = await Promise.all(
    [...versionIds].map((id) =>
      id ? loadQuestionnaireVersion(database, id) : null
    )
  );
  const layouts = new Map(
    versions.map(
      (version) =>
        [
          version?.id,
          version ? wellnessColumns(version.forms) : defaultColumns,
        ] as const
    )
  );
  const columns = [
    ...new Map(
      [...layouts.values()].flat().map((column) => [column.key, column])
    ).values(),
  ].sort((a, b) => Number(a.form === "POST") - Number(b.form === "POST"));

  function readAnswers(
    entry: (typeof rawPlayers)[number]["entries"][number],
    version: LoadedVersion
  ) {
    const values = new Map(
      entry.answers.map((answer) => [answer.itemId, answer.value])
    );
    const answers: Record<string, WellnessValue> = {};
    for (const item of [...version.forms.PRE, ...version.forms.POST]) {
      const key = `${item.form}:${item.questionKey}`;
      const value = values.get(item.id);
      if (typeof value === "string") {
        answers[key] =
          item.options?.find((option) => option.value === value)?.label ??
          value;
      } else if (typeof value === "boolean" || typeof value === "number") {
        answers[key] = value;
      }
    }
    for (const column of layouts.get(version.id) ?? []) {
      if (column.metric && column.source && answers[column.key] == null) {
        const value = entry[column.metric];
        answers[column.key] = value == null ? null : Number(value);
      }
    }
    return answers;
  }

  const players: TeamWellnessPlayer[] = rawPlayers.map((player) => {
    const intervals = intervalsByPlayerId.get(player.id) ?? [];
    return {
      id: player.id,
      imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
      name: player.name,
      status: player.status,
      currentStreak: effectiveCurrentStreak({
        currentStreak: player.currentStreak,
        streakSeasonId: player.streakSeasonId,
        activeSeasonId: activeSeason?.id ?? null,
      }),
      injuryExemptOnEvaluatedDay: isInjuryActiveOnDay(
        intervals,
        evaluatedCivil
      ),
      entries: player.entries.map((entry) => {
        const version = versions.find(
          (v) => v?.id === entry.questionnaireVersionId
        );
        return {
          answers: version ? readAnswers(entry, version) : undefined,
          date: toIsoRequired(entry.date),
          recovery: entry.recovery,
          energy: entry.energy,
          soreness: entry.soreness,
          sleepHours:
            entry.sleepHours === null || entry.sleepHours === undefined
              ? null
              : Number(entry.sleepHours),
          sleepQuality: entry.sleepQuality,
          rpe: entry.rpe,
          duration: entry.duration,
          preFilledAt: toIsoOrNull(entry.preFilledAt),
          postFilledAt: toIsoOrNull(entry.postFilledAt),
          physioAlert: entry.physioAlert,
        };
      }),
      stats: player.stats.map((stat) => ({
        riskLevel: stat.riskLevel,
        acwr:
          stat.acwr === null || stat.acwr === undefined
            ? null
            : Number(stat.acwr),
      })),
    };
  });

  const todayEntries = players.flatMap((player) => player.entries);
  const recoveryValues = todayEntries
    .map((entry) => entry.recovery)
    .filter((value): value is number => typeof value === "number");
  const energyValues = todayEntries
    .map((entry) => entry.energy)
    .filter((value): value is number => typeof value === "number");
  const sorenessValues = todayEntries
    .map((entry) => entry.soreness)
    .filter((value): value is number => typeof value === "number");

  return {
    team: {
      id: team.id,
      name: team.name,
      logoUrl: resolveStorageUrl(team.logoUrl, "thumb"),
    },
    activeSeason,
    columns,
    players,
    summary: {
      recoveryAverage: average(recoveryValues),
      energyAverage: average(energyValues),
      sorenessAverage: average(sorenessValues),
      preCompletedCount: players.filter((player) =>
        Boolean(player.entries[0]?.preFilledAt)
      ).length,
      postCompletedCount: players.filter((player) =>
        Boolean(player.entries[0]?.postFilledAt)
      ).length,
      alertCount: players.filter((player) => {
        const entry = player.entries[0];
        const riskLevel = player.stats[0]?.riskLevel;

        return (
          Boolean(entry?.physioAlert) ||
          riskLevel === "HIGH" ||
          riskLevel === "CRITICAL"
        );
      }).length,
      pendingCount: players.filter((player) => {
        if (player.injuryExemptOnEvaluatedDay) {
          return false;
        }
        const entry = player.entries[0];
        return !(entry?.preFilledAt && entry?.postFilledAt);
      }).length,
    },
    todayLabel: new Date(`${evaluatedCivil}T12:00:00.000Z`).toLocaleDateString(
      "es-ES",
      {
        day: "2-digit",
        month: "long",
        timeZone: "UTC",
      }
    ),
    evaluatedDate: evaluatedCivil,
  };
}
