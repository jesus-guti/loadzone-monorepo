"use server";

import { database } from "@repo/database";
import type { AgeBand } from "@repo/database/age-band-policy";
import {
  evaluateAndEmitCareAlert,
  PLAYER_CARE_CONFIRM_MESSAGE,
} from "@repo/database/care-alerts";
import {
  type AnswerValue,
  type CheckInFormKey,
  type ProjectedMetrics,
  parseAnswer,
  projectMetrics,
} from "@repo/database/check-in-questionnaire";
import {
  loadQuestionnaireVersion,
  versionToDraft,
} from "@repo/database/check-in-questionnaire-store";
import { recomputeAndPersistPlayerStreak } from "@repo/database/recompute-player-streak";
import { civilDateToUtcMidnight } from "@repo/database/recoverable-streak";
import {
  evaluateImmediateWellnessFlags,
  type ImmediateWellnessFlag,
  parseWellnessLimits,
  WELLNESS_METRICS,
  type WellnessLimits,
} from "@repo/database/wellness-limits";
import { z } from "zod";

const submissionSchema = z.object({
  token: z.string(),
  date: z.string(),
  versionId: z.string(),
  form: z.enum(["PRE", "POST"]),
  teamSessionId: z.string().optional(),
});

type ActionResult = {
  success: boolean;
  error?: string;
  physioAlert?: boolean;
  currentStreak?: number;
  restarted?: boolean;
  /** Immediate wellness flags at submit time. */
  wellnessFlags?: ImmediateWellnessFlag[];
  /** Calm Player confirm when a care flag is present (not Guardian delivery). */
  careConfirm?: boolean;
  careConfirmMessage?: string;
};

type CareAlertPlayerContext = {
  playerId: string;
  playerDisplayName: string;
  teamTimezone: string;
  teamAgeBandPolicy: unknown;
  clubAgeBandPolicy: unknown;
  reminderConsentPolicy: unknown;
  dateOfBirth: Date | null;
  ageBandOverride: AgeBand | null;
};

type SubmissionContext = {
  playerId: string;
  seasonId: string;
  teamId: string;
  timeZone: string;
  wellnessLimits: WellnessLimits | null;
  care: CareAlertPlayerContext;
};

type ParsedSubmission = {
  ctx: SubmissionContext;
  entryDate: Date;
  form: CheckInFormKey;
  versionId: string;
  teamSessionId?: string;
  answers: Array<{ itemId: string; value: AnswerValue }>;
  metrics: ProjectedMetrics;
};

type SubmissionParseResult =
  | { ok: true; data: ParsedSubmission }
  | { ok: false; error: string };

async function getPlayerWithSeason(
  token: string,
  entryDate: Date
): Promise<SubmissionContext | null> {
  const player = await database.player.findUnique({
    where: { token, isArchived: false },
    select: {
      id: true,
      teamId: true,
      name: true,
      dateOfBirth: true,
      ageBandOverride: true,
      team: {
        select: {
          timezone: true,
          wellnessLimits: true,
          ageBandPolicy: true,
          reminderConsentPolicy: true,
          club: {
            select: {
              ageBandPolicy: true,
            },
          },
          seasons: {
            where: {
              startDate: { lte: entryDate },
              endDate: { gte: entryDate },
            },
            orderBy: { startDate: "desc" },
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  });

  if (!player) {
    return null;
  }

  const seasonId = player.team.seasons[0]?.id;
  if (!seasonId) {
    return null;
  }

  const timeZone = player.team.timezone || "Europe/Madrid";

  return {
    playerId: player.id,
    seasonId,
    teamId: player.teamId,
    timeZone,
    wellnessLimits: parseWellnessLimits(player.team.wellnessLimits),
    care: {
      playerId: player.id,
      playerDisplayName: player.name,
      teamTimezone: timeZone,
      teamAgeBandPolicy: player.team.ageBandPolicy,
      clubAgeBandPolicy: player.team.club.ageBandPolicy,
      reminderConsentPolicy: player.team.reminderConsentPolicy,
      dateOfBirth: player.dateOfBirth,
      ageBandOverride: player.ageBandOverride,
    },
  };
}

async function parseSubmission(
  formData: FormData,
  expectedForm: CheckInFormKey
): Promise<SubmissionParseResult> {
  const raw = Object.fromEntries(formData.entries());
  const parsed = submissionSchema.safeParse(raw);

  if (!parsed.success || parsed.data.form !== expectedForm) {
    return { ok: false, error: "Datos no válidos. Revisa los campos." };
  }

  const entryDate = civilDateToUtcMidnight(parsed.data.date);
  const ctx = await getPlayerWithSeason(parsed.data.token, entryDate);
  if (!ctx) {
    return { ok: false, error: "Jugador o temporada no encontrados." };
  }

  const owner = await database.questionnaireVersion.findFirst({
    where: {
      id: parsed.data.versionId,
      questionnaire: { teamId: ctx.teamId },
    },
    select: { id: true },
  });
  const version = owner
    ? await loadQuestionnaireVersion(database, owner.id)
    : null;
  if (!version) {
    return { ok: false, error: "Formulario no encontrado." };
  }

  // A day stays on the Version it was first submitted against.
  const existing = await database.dailyEntry.findUnique({
    where: { playerId_date: { playerId: ctx.playerId, date: entryDate } },
    select: { questionnaireVersionId: true },
  });
  if (
    existing?.questionnaireVersionId &&
    existing.questionnaireVersionId !== version.id
  ) {
    return {
      ok: false,
      error: "El cuestionario de tu equipo ha cambiado. Recarga la página.",
    };
  }

  const answers: ParsedSubmission["answers"] = [];
  const byKey = new Map<string, AnswerValue | null>();
  for (const item of version.forms[expectedForm]) {
    const result = parseAnswer(
      item,
      formData.get(`answer:${item.questionKey}`)
    );
    if (!result.ok) {
      return { ok: false, error: `Respuesta no válida: ${item.label}.` };
    }
    if (item.required && result.value === null) {
      return { ok: false, error: `Falta completar: ${item.label}.` };
    }
    byKey.set(item.questionKey, result.value);
    if (result.value !== null) {
      answers.push({ itemId: item.id, value: result.value });
    }
  }
  if (version.forms[expectedForm].length === 0) {
    return { ok: false, error: "Este formulario no tiene preguntas." };
  }

  return {
    ok: true,
    data: {
      ctx,
      entryDate,
      form: expectedForm,
      versionId: version.id,
      teamSessionId:
        parsed.data.teamSessionId && parsed.data.teamSessionId.length > 0
          ? parsed.data.teamSessionId
          : undefined,
      answers,
      metrics: projectMetrics({
        draft: versionToDraft(version),
        form: expectedForm,
        answers: byKey,
      }),
    },
  };
}

/** Metric columns written by this save; untouched columns keep their value. */
function metricColumns(metrics: ProjectedMetrics) {
  return {
    recovery: metrics.recovery,
    energy: metrics.energy,
    soreness: metrics.soreness,
    sleepHours: metrics.sleepHours,
    sleepQuality: metrics.sleepQuality,
    rpe: metrics.rpe,
    duration: metrics.duration,
  };
}

/** Writes the DailyEntry (projection columns) and this form's answers in one transaction. */
async function persistSubmission(
  submission: ParsedSubmission,
  extra: { physioAlert?: boolean }
): Promise<void> {
  const now = new Date();
  const filledAt =
    submission.form === "PRE" ? { preFilledAt: now } : { postFilledAt: now };
  const columns = {
    ...metricColumns(submission.metrics),
    ...(extra.physioAlert === undefined
      ? {}
      : { physioAlert: extra.physioAlert }),
    ...filledAt,
  };

  await database.$transaction(async (tx) => {
    const entry = await tx.dailyEntry.upsert({
      where: {
        playerId_date: {
          playerId: submission.ctx.playerId,
          date: submission.entryDate,
        },
      },
      create: {
        date: submission.entryDate,
        playerId: submission.ctx.playerId,
        seasonId: submission.ctx.seasonId,
        teamSessionId: submission.teamSessionId,
        questionnaireVersionId: submission.versionId,
        ...columns,
      },
      update: {
        teamSessionId: submission.teamSessionId,
        questionnaireVersionId: submission.versionId,
        ...columns,
      },
      select: { id: true },
    });

    await tx.checkInAnswer.deleteMany({
      where: { dailyEntryId: entry.id, item: { form: submission.form } },
    });
    if (submission.answers.length > 0) {
      await tx.checkInAnswer.createMany({
        data: submission.answers.map((answer) => ({
          dailyEntryId: entry.id,
          itemId: answer.itemId,
          value: answer.value,
          answeredAt: now,
        })),
      });
    }
  });
}

function hasWellnessMetric(metrics: ProjectedMetrics): boolean {
  return WELLNESS_METRICS.some((key) => metrics[key] !== undefined);
}

async function saveCheckIn(
  formData: FormData,
  form: CheckInFormKey
): Promise<ActionResult> {
  const submission = await parseSubmission(formData, form);
  if (!submission.ok) {
    return { success: false, error: submission.error };
  }
  const parsed = submission.data;
  const metrics = parsed.metrics;
  const sorenessAnswered = metrics.soreness !== undefined;
  const physioAlert = sorenessAnswered ? metrics.soreness === 5 : undefined;
  const wellnessFlags = evaluateImmediateWellnessFlags(
    metrics,
    parsed.ctx.wellnessLimits
  );

  await persistSubmission(parsed, { physioAlert });
  const streak = await maybePersistStreak(parsed).catch(() => {
    console.error("Check-in saved but streak calculation failed");
    return null;
  });

  // PRE always closed the care loop; POST only when it carries wellness metrics.
  const careResult =
    form === "PRE" || hasWellnessMetric(metrics)
      ? await evaluateAndEmitCareAlert({
          ...parsed.ctx.care,
          signals: { physioAlert: physioAlert ?? false, wellnessFlags },
          checkInCompleted: true,
        }).catch(() => {
          console.error("Check-in saved but care alert evaluation failed");
          return { careFlagPresent: false };
        })
      : { careFlagPresent: false };

  return {
    success: true,
    physioAlert: physioAlert ?? false,
    wellnessFlags,
    currentStreak: streak?.currentStreak,
    restarted: streak?.restarted,
    careConfirm: careResult.careFlagPresent,
    careConfirmMessage: careResult.careFlagPresent
      ? PLAYER_CARE_CONFIRM_MESSAGE
      : undefined,
  };
}

export async function savePreSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    return await saveCheckIn(formData, "PRE");
  } catch {
    return { success: false, error: "Error al guardar. Inténtalo de nuevo." };
  }
}

export async function savePostSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    return await saveCheckIn(formData, "POST");
  } catch {
    return { success: false, error: "Error al guardar. Inténtalo de nuevo." };
  }
}

async function maybePersistStreak(
  parsedSubmission: ParsedSubmission
): Promise<{ currentStreak: number; restarted: boolean } | null> {
  const result = await recomputeAndPersistPlayerStreak({
    playerId: parsedSubmission.ctx.playerId,
    seasonId: parsedSubmission.ctx.seasonId,
  });

  if (!result) {
    return null;
  }

  return {
    currentStreak: result.currentStreak,
    restarted: result.restarted,
  };
}
