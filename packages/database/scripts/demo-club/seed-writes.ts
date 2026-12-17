/** Prisma writes for a generated demo plan. The club and user already exist. */

import { presetDraft } from "../../check-in-questionnaire";
import {
  loadQuestionnaireVersion,
  publishQuestionnaireVersion,
} from "../../check-in-questionnaire-store";
import { DEMO_TIMEZONE } from "../../demo-team-plan";
import type { Prisma, PrismaClient } from "../../generated/client";
import { DEMO_TEAM_CATEGORY, DEMO_TEAM_NAME } from "./constants";
import type { DemoClubPlan, DemoSession } from "./generate";

export type TemplateRef = {
  readonly id: string;
  readonly questionIds: Readonly<Record<string, string>>;
};

export type WriteContext = {
  readonly clubId: string;
  readonly pre: TemplateRef;
  readonly post: TemplateRef;
  readonly wellnessLimits: Prisma.InputJsonValue;
};

const CHUNK = 400;

function civil(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let offset = 0; offset < items.length; offset += CHUNK) {
    out.push(items.slice(offset, offset + CHUNK));
  }
  return out;
}

async function writeSession(
  db: PrismaClient,
  input: {
    clubId: string;
    teamId: string;
    playerIds: readonly string[];
    session: DemoSession;
  }
): Promise<string> {
  const { session, playerIds } = input;
  const idOf = (index: number): string => playerIds[index] as string;
  const lineup = session.lineup;
  const created = await db.teamSession.create({
    data: {
      clubId: input.clubId,
      teamId: input.teamId,
      title: session.title,
      description: session.description,
      location: session.location,
      type: session.type,
      status: "COMPLETED",
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      timezone: DEMO_TIMEZONE,
      durationMinutes: session.durationMinutes,
      sharedMinutes: session.sharedMinutes,
      appliesToAllPlayers: true,
      ...(lineup
        ? {
            lineup: {
              create: {
                formation: lineup.formation,
                players: {
                  create: [
                    ...lineup.starterIndexes.map((index, order) => ({
                      playerId: idOf(index),
                      role: "STARTER" as const,
                      sortOrder: order,
                    })),
                    ...lineup.benchIndexes.map((index, order) => ({
                      playerId: idOf(index),
                      role: "BENCH" as const,
                      sortOrder: order,
                    })),
                  ],
                },
                substitutions: {
                  create: lineup.substitutions.map((change) => ({
                    minute: change.minute,
                    playerOutId: idOf(change.outIndex),
                    playerInId: idOf(change.inIndex),
                  })),
                },
              },
            },
          }
        : {}),
    },
    select: { id: true },
  });
  await db.sessionAttendance.createMany({
    data: session.attendance.map((row) => ({
      teamSessionId: created.id,
      playerId: idOf(row.playerIndex),
      status: row.status,
      minutesPlayed: row.minutesPlayed,
      notes: row.notes,
      markedAt: row.markedAt,
    })),
  });
  return created.id;
}

type SubmissionDraft = {
  readonly key: string;
  readonly data: {
    templateId: string;
    playerId: string;
    teamSessionId: string;
    submittedAt: Date;
    date: Date;
  };
  readonly answers: readonly { questionId: string; value: number }[];
};

function submissionsFor(
  ctx: WriteContext,
  session: DemoSession,
  sessionId: string,
  playerIds: readonly string[]
): SubmissionDraft[] {
  const drafts: SubmissionDraft[] = [];
  const date = civil(session.date);
  for (const checkIn of session.checkIns) {
    const playerId = playerIds[checkIn.playerIndex] as string;
    if (checkIn.pre) {
      const { wellness } = checkIn.pre;
      drafts.push({
        key: `${sessionId}:${playerId}:pre`,
        data: {
          templateId: ctx.pre.id,
          playerId,
          teamSessionId: sessionId,
          submittedAt: checkIn.pre.at,
          date,
        },
        answers: Object.entries(wellness).map(([key, value]) => ({
          questionId: ctx.pre.questionIds[key] as string,
          value,
        })),
      });
    }
    if (checkIn.post) {
      drafts.push({
        key: `${sessionId}:${playerId}:post`,
        data: {
          templateId: ctx.post.id,
          playerId,
          teamSessionId: sessionId,
          submittedAt: checkIn.post.at,
          date,
        },
        answers: [
          {
            questionId: ctx.post.questionIds.rpe as string,
            value: checkIn.post.rpe,
          },
        ],
      });
    }
  }
  return drafts;
}

export async function writeDemoData(
  db: PrismaClient,
  ctx: WriteContext,
  plan: DemoClubPlan
): Promise<{
  firstPlayerToken: string;
  teamId: string;
  players: { id: string; shirtNumber: number }[];
}> {
  const team = await db.team.create({
    data: {
      clubId: ctx.clubId,
      name: DEMO_TEAM_NAME,
      category: DEMO_TEAM_CATEGORY,
      timezone: DEMO_TIMEZONE,
      wellnessLimits: ctx.wellnessLimits,
      forms: {
        create: [
          { templateId: ctx.pre.id, fillMoment: "PRE_SESSION" },
          { templateId: ctx.post.id, fillMoment: "POST_SESSION" },
        ],
      },
    },
    select: { id: true },
  });
  // Version 1 of the Team's Check-in Questionnaire: the long Preset the history was answered against.
  const { versionId } = await publishQuestionnaireVersion(db, {
    teamId: team.id,
    draft: presetDraft("long"),
    presetCode: "long",
  });
  const version = await loadQuestionnaireVersion(db, versionId);
  const itemIdByMetric = new Map(
    [...(version?.forms.PRE ?? []), ...(version?.forms.POST ?? [])].map(
      (item) => [item.questionKey, item.id] as const
    )
  );

  const season = await db.season.create({
    data: {
      teamId: team.id,
      name: plan.season.name,
      startDate: civil(plan.season.startDate),
      endDate: civil(plan.season.endDate),
      preSeasonEnd: civil(plan.season.preSeasonEnd),
    },
    select: { id: true },
  });

  const playerIds: string[] = [];
  const players: { id: string; shirtNumber: number }[] = [];
  let firstPlayerToken = "";
  for (const player of plan.players) {
    const row = await db.player.create({
      data: {
        teamId: team.id,
        name: player.name,
        playingPosition: player.position,
        shirtNumber: player.shirtNumber,
        dateOfBirth: civil(player.dateOfBirth),
        status: player.status,
        streakSeasonId: season.id,
      },
      select: { id: true, token: true },
    });
    playerIds.push(row.id);
    players.push({ id: row.id, shirtNumber: player.shirtNumber });
    firstPlayerToken ||= row.token;
  }

  for (const injury of plan.injuries) {
    await db.injury.create({
      data: {
        playerId: playerIds[injury.playerIndex] as string,
        teamId: team.id,
        startDate: civil(injury.startDate),
        endDate: injury.endDate ? civil(injury.endDate) : null,
        expectedReturnDate: injury.expectedReturnDate
          ? civil(injury.expectedReturnDate)
          : null,
        cause: injury.cause,
        severity: injury.severity,
        regionDetail: injury.regionDetail,
        staffNotes: injury.staffNotes,
        regions: {
          create: injury.regionIds.map((regionId) => ({ regionId })),
        },
      },
    });
  }

  const drafts: SubmissionDraft[] = [];
  const entries: Prisma.DailyEntryCreateManyInput[] = [];
  const entryDrafts: {
    session: DemoSession;
    sessionId: string;
  }[] = [];
  for (const session of plan.sessions) {
    const sessionId = await writeSession(db, {
      clubId: ctx.clubId,
      teamId: team.id,
      playerIds,
      session,
    });
    drafts.push(...submissionsFor(ctx, session, sessionId, playerIds));
    entryDrafts.push({ session, sessionId });
  }

  const submissionIdByKey = new Map<string, string>();
  for (const batch of chunks(drafts)) {
    const rows = await db.formSubmission.createManyAndReturn({
      data: batch.map((draft) => draft.data),
      select: {
        id: true,
        playerId: true,
        teamSessionId: true,
        templateId: true,
      },
    });
    for (const row of rows) {
      const kind = row.templateId === ctx.pre.id ? "pre" : "post";
      submissionIdByKey.set(
        `${row.teamSessionId}:${row.playerId}:${kind}`,
        row.id
      );
    }
  }
  const answers: Prisma.FormAnswerCreateManyInput[] = [];
  for (const draft of drafts) {
    const submissionId = submissionIdByKey.get(draft.key) as string;
    for (const answer of draft.answers) {
      answers.push({ submissionId, ...answer });
    }
  }
  for (const batch of chunks(answers)) {
    await db.formAnswer.createMany({ data: batch });
  }

  for (const { session, sessionId } of entryDrafts) {
    for (const checkIn of session.checkIns) {
      const playerId = playerIds[checkIn.playerIndex] as string;
      const preKey = `${sessionId}:${playerId}:pre`;
      const postKey = `${sessionId}:${playerId}:post`;
      entries.push({
        date: civil(session.date),
        playerId,
        seasonId: season.id,
        teamSessionId: sessionId,
        questionnaireVersionId: versionId,
        formSubmissionId:
          submissionIdByKey.get(preKey) ?? submissionIdByKey.get(postKey),
        recovery: checkIn.pre?.wellness.recovery,
        energy: checkIn.pre?.wellness.energy,
        soreness: checkIn.pre?.wellness.soreness,
        sleepHours: checkIn.pre?.wellness.sleepHours,
        sleepQuality: checkIn.pre?.wellness.sleepQuality,
        preFilledAt: checkIn.pre?.at,
        physioAlert: checkIn.pre?.wellness.soreness === 5,
        rpe: checkIn.post?.rpe,
        postFilledAt: checkIn.post?.at,
      });
    }
  }
  for (const batch of chunks(entries)) {
    await db.dailyEntry.createMany({ data: batch });
  }

  // Per-item answers mirror the metric columns, as the migration backfill does.
  const written = await db.dailyEntry.findMany({
    where: { seasonId: season.id },
    select: {
      id: true,
      recovery: true,
      energy: true,
      soreness: true,
      sleepHours: true,
      sleepQuality: true,
      rpe: true,
      preFilledAt: true,
      postFilledAt: true,
    },
  });
  const checkInAnswers: Prisma.CheckInAnswerCreateManyInput[] = [];
  for (const entry of written) {
    const values: [string, unknown, Date | null][] = [
      ["recovery", entry.recovery, entry.preFilledAt],
      ["energy", entry.energy, entry.preFilledAt],
      ["soreness", entry.soreness, entry.preFilledAt],
      ["sleepHours", entry.sleepHours, entry.preFilledAt],
      ["sleepQuality", entry.sleepQuality, entry.preFilledAt],
      ["rpe", entry.rpe, entry.postFilledAt],
    ];
    for (const [key, value, at] of values) {
      const itemId = itemIdByMetric.get(key);
      if (itemId && value !== null && value !== undefined) {
        checkInAnswers.push({
          dailyEntryId: entry.id,
          itemId,
          value: Number(value),
          answeredAt: at ?? new Date(),
        });
      }
    }
  }
  for (const batch of chunks(checkInAnswers)) {
    await db.checkInAnswer.createMany({ data: batch });
  }
  return { firstPlayerToken, teamId: team.id, players };
}
