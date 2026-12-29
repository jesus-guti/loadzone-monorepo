"use server";

import { database } from "@repo/database";
import {
  isPhysicalTestKind,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { toCivilDateString } from "@repo/database/recoverable-streak";
import { fromWallClock, toWallClock } from "@repo/database/team-time";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { blankToNull } from "@/lib/blank-to-null";
import { optionalFormEntry } from "@/lib/optional-form-entry";
import { sessionOpenHref } from "@/lib/session-href";
import { resolveTeamTimeZone } from "@/lib/team-timezone";
import { buildQuickSessionDraft, movedSessionWindow } from "../quick-session";
import { SESSION_MINUTES_MAX, SESSION_MINUTES_MIN } from "../session-duration";
import { createdSessionHref } from "../session-open";
import { type TrainingDayName, trainingDayName } from "../training-day-name";

type ActionResult = {
  success: boolean;
  error?: string;
  sessionId?: string;
  href?: string;
};

const wallClockSchema = z.templateLiteral([
  z.iso.date(),
  "T",
  z.iso.time({ precision: -1 }),
]);

const createSessionSchema = z.object({
  type: z.enum(["TRAINING", "MATCH"]),
  startsAt: wallClockSchema,
  opponent: z.string().max(80).optional(),
  plannedMinutes: z.coerce
    .number()
    .int()
    .min(SESSION_MINUTES_MIN)
    .max(SESSION_MINUTES_MAX)
    .optional(),
  physicalTests: z.array(z.custom<PhysicalTestKind>(isPhysicalTestKind)),
});

const moveSessionSchema = z.object({
  sessionId: z.string().min(1),
  startsAt: wallClockSchema,
});

function shiftWallClock(
  wallClock: string,
  edit: { readonly from: string; readonly to: string }
): string {
  const [start, from, to] = [wallClock, edit.from, edit.to].map((value) =>
    Date.parse(`${value}Z`)
  );
  return new Date(start + to - from).toISOString().slice(0, 16);
}

async function trainingNameForNewSession(
  teamId: string,
  timeZone: string,
  startsAt: Date
): Promise<TrainingDayName | null> {
  const matches = await database.teamSession.findMany({
    where: { teamId, type: "MATCH" },
    select: { startsAt: true, status: true, timezone: true },
  });
  return trainingDayName(
    toCivilDateString(startsAt, timeZone),
    matches.map((match) => ({
      date: toCivilDateString(match.startsAt, match.timezone || timeZone),
      cancelled: match.status === "CANCELLED",
    }))
  );
}

export async function createSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.activeTeam && staffContext.club)) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const opponentInput = formData.get("opponent");
    const parsed = createSessionSchema.safeParse({
      type: formData.get("type"),
      startsAt: formData.get("startsAt"),
      opponent:
        typeof opponentInput === "string"
          ? opponentInput.trim() || undefined
          : undefined,
      plannedMinutes: formData.get("plannedMinutes") ?? undefined,
      physicalTests: formData.getAll("physicalTests"),
    });
    if (!parsed.success) {
      return { success: false, error: "Elige el tipo y la hora." };
    }

    const team = staffContext.activeTeam;
    const timeZone = resolveTeamTimeZone(team.timezone);
    const startsAt = fromWallClock(parsed.data.startsAt, timeZone);
    const draft = buildQuickSessionDraft(
      parsed.data.type,
      startsAt,
      parsed.data.type === "TRAINING" ? parsed.data.plannedMinutes : undefined
    );
    const named =
      parsed.data.type === "TRAINING"
        ? await trainingNameForNewSession(team.id, timeZone, startsAt)
        : null;
    const opponent =
      parsed.data.type === "MATCH" ? parsed.data.opponent : undefined;
    const title = opponent
      ? `${draft.title} vs ${opponent}`
      : (named?.title ?? draft.title);
    const created = await database.teamSession.create({
      data: {
        clubId: staffContext.club.id,
        teamId: team.id,
        title,
        description: named?.description ?? null,
        type: draft.type,
        visibility: "TEAM_PRIVATE",
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        timezone: team.timezone,
        preReminderMinutes: team.preSessionReminderMinutes,
        postReminderMinutes: team.postSessionReminderMinutes,
        createdByMembershipId: staffContext.membershipId,
        physicalTests: {
          create: [...new Set(parsed.data.physicalTests)].map((kind) => ({
            kind,
          })),
        },
      },
      select: { id: true },
    });

    revalidatePath("/sessions", "layout");
    revalidatePath("/tests");
    return {
      success: true,
      sessionId: created.id,
      href: createdSessionHref(parsed.data.type, created.id),
    };
  } catch {
    return { success: false, error: "Error al crear la sesión." };
  }
}

/** Calendar drag: move one session onto another day. Same row, same length. */
export async function moveSession(input: {
  sessionId: string;
  startsAt: string;
}): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.activeTeam && staffContext.club)) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = moveSessionSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Datos no válidos" };
    }

    const source = await database.teamSession.findFirst({
      where: {
        id: parsed.data.sessionId,
        teamId: staffContext.activeTeam.id,
      },
      select: { id: true, startsAt: true, endsAt: true },
    });
    if (!source) {
      return { success: false, error: "No se puede mover esta sesión." };
    }

    const window = movedSessionWindow(
      source,
      fromWallClock(
        parsed.data.startsAt,
        resolveTeamTimeZone(staffContext.activeTeam.timezone)
      )
    );
    await database.teamSession.update({
      where: { id: source.id },
      data: {
        startsAt: window.startsAt,
        endsAt: window.endsAt,
      },
    });

    revalidatePath("/sessions", "layout");
    return { success: true, sessionId: source.id };
  } catch {
    return { success: false, error: "Error al mover la sesión." };
  }
}

const reminderMinutesSchema = z
  .string()
  .pipe(z.coerce.number<string>().int().min(0).max(1440))
  .nullish();

const updateSessionSchema = z
  .object({
    sessionId: z.string().min(1),
    title: z.string().min(2).max(100),
    description: z
      .string()
      .trim()
      .max(280, "La descripción admite 280 caracteres.")
      .nullish(),
    type: z.enum(["TRAINING", "MATCH", "RECOVERY", "OTHER"]),
    visibility: z.enum(["TEAM_PRIVATE", "CLUB_SHARED"]),
    location: z.string().max(150).nullish(),
    notes: z.string().max(1000).nullish(),
    startsAt: wallClockSchema,
    endsAt: wallClockSchema,
    preReminderMinutes: reminderMinutesSchema,
    postReminderMinutes: reminderMinutesSchema,
    scope: z.enum(["instance", "futureAndCurrent"]).default("instance"),
  })
  .refine((data) => data.startsAt < data.endsAt, {
    message: "La sesión debe terminar después de empezar.",
    path: ["endsAt"],
  });

export async function updateSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.activeTeam && staffContext.club)) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = updateSessionSchema.safeParse({
      sessionId: formData.get("sessionId"),
      title: formData.get("title"),
      description: blankToNull(formData.get("description")),
      type: formData.get("type"),
      visibility: formData.get("visibility"),
      location: blankToNull(formData.get("location")),
      notes: blankToNull(formData.get("notes")),
      startsAt: formData.get("startsAt"),
      endsAt: formData.get("endsAt"),
      preReminderMinutes: blankToNull(formData.get("preReminderMinutes")),
      postReminderMinutes: blankToNull(formData.get("postReminderMinutes")),
      scope: optionalFormEntry(formData.get("scope")),
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos",
      };
    }

    const session = await database.teamSession.findFirst({
      where: {
        id: parsed.data.sessionId,
        teamId: staffContext.activeTeam.id,
      },
      select: {
        id: true,
        seriesId: true,
        startsAt: true,
        endsAt: true,
      },
    });

    if (!session) {
      return { success: false, error: "Sesión no encontrada." };
    }

    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
    const startsAt = fromWallClock(parsed.data.startsAt, timeZone);
    const endsAt = fromWallClock(parsed.data.endsAt, timeZone);

    const sharedData = {
      title: parsed.data.title,
      description: parsed.data.description,
      type: parsed.data.type,
      visibility: parsed.data.visibility,
      location: parsed.data.location,
      notes: parsed.data.notes,
      preReminderMinutes: parsed.data.preReminderMinutes,
      postReminderMinutes: parsed.data.postReminderMinutes,
    };

    if (parsed.data.scope === "futureAndCurrent" && session.seriesId) {
      const edit = {
        from: toWallClock(session.startsAt, timeZone),
        to: parsed.data.startsAt,
      };
      const durationMs = endsAt.getTime() - startsAt.getTime();
      const futureSessions = await database.teamSession.findMany({
        where: {
          seriesId: session.seriesId,
          startsAt: { gte: session.startsAt },
        },
        select: { id: true, startsAt: true },
      });

      await database.$transaction(
        futureSessions.map((entry) => {
          const newStart = fromWallClock(
            shiftWallClock(toWallClock(entry.startsAt, timeZone), edit),
            timeZone
          );
          const newEnd = new Date(newStart.getTime() + durationMs);
          return database.teamSession.update({
            where: { id: entry.id },
            data: {
              ...sharedData,
              startsAt: newStart,
              endsAt: newEnd,
            },
          });
        })
      );
    } else {
      await database.teamSession.update({
        where: { id: session.id },
        data: {
          ...sharedData,
          startsAt,
          endsAt,
        },
      });
    }

    revalidatePath("/sessions", "layout");
    return {
      success: true,
      sessionId: session.id,
      href: sessionOpenHref(session.id),
    };
  } catch {
    return { success: false, error: "Error al actualizar la sesión." };
  }
}

export async function deleteSession(sessionId: string): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.activeTeam && staffContext.club)) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const { count } = await database.teamSession.deleteMany({
      where: {
        id: z.string().min(1).parse(sessionId),
        teamId: staffContext.activeTeam.id,
      },
    });
    if (count === 0) {
      return { success: false, error: "Sesión no encontrada." };
    }

    revalidatePath("/sessions", "layout");
    revalidatePath("/tests");
    return { success: true, href: "/sessions" };
  } catch (cause) {
    console.error("deleteSession", cause);
    return { success: false, error: "No se pudo eliminar la sesión." };
  }
}

export async function cancelSession(sessionId: string): Promise<void> {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.activeTeam && staffContext.club)) {
    throw new Error("Equipo no encontrado");
  }

  const session = await database.teamSession.findFirst({
    where: {
      id: sessionId,
      teamId: staffContext.activeTeam.id,
    },
    select: { id: true },
  });

  if (!session) {
    throw new Error("No tienes acceso a esta sesión.");
  }

  await database.teamSession.update({
    where: { id: session.id },
    data: { status: "CANCELLED" },
  });

  revalidatePath("/sessions", "layout");
  revalidatePath(`/sessions/${session.id}`);
}

const trainingRecordSchema = z.object({
  sessionId: z.string().min(1),
  sharedMinutes: z
    .number()
    .int()
    .min(SESSION_MINUTES_MIN)
    .max(SESSION_MINUTES_MAX)
    .nullable(),
  players: z.array(
    z.object({
      playerId: z.string().min(1),
      status: z.enum(["PENDING", "PRESENT", "ABSENT", "LATE", "EXCUSED"]),
      minutesPlayed: z
        .number()
        .int()
        .min(0)
        .max(SESSION_MINUTES_MAX)
        .nullable(),
    })
  ),
});

/** Team minutes, attendance and per-player exceptions of a non-match session. A null team value leaves the stored one alone. */
export async function saveTrainingRecord(
  input: z.infer<typeof trainingRecordSchema>
): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext) {
      return { success: false, error: "No autorizado" };
    }

    const parsed = trainingRecordSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Datos no válidos" };
    }
    const { sessionId, sharedMinutes, players } = parsed.data;

    const session = await database.teamSession.findFirst({
      where: {
        id: sessionId,
        teamId: { in: staffContext.teams.map((team) => team.id) },
      },
      select: { id: true, teamId: true, type: true, status: true },
    });
    if (!session || session.status === "CANCELLED") {
      return { success: false, error: "Sesión no encontrada." };
    }
    if (session.type === "MATCH") {
      return { success: false, error: "Un partido no usa minutos de equipo." };
    }

    const ids = new Set(players.map((player) => player.playerId));
    if (ids.size !== players.length) {
      return { success: false, error: "Un jugador no puede repetirse" };
    }
    const roster = await database.player.findMany({
      where: {
        teamId: session.teamId,
        isArchived: false,
        id: { in: [...ids] },
      },
      select: { id: true },
    });
    if (roster.length !== ids.size) {
      return { success: false, error: "Hay jugadores que no son del equipo" };
    }

    const markedAt = new Date();
    await database.$transaction([
      ...(sharedMinutes === null
        ? []
        : [
            database.teamSession.update({
              where: { id: session.id },
              data: { sharedMinutes },
            }),
          ]),
      ...players.map(({ playerId, status, minutesPlayed }) =>
        database.sessionAttendance.upsert({
          where: {
            teamSessionId_playerId: { teamSessionId: session.id, playerId },
          },
          create: {
            teamSessionId: session.id,
            playerId,
            status,
            minutesPlayed,
            markedAt,
          },
          update: { status, minutesPlayed, markedAt },
        })
      ),
    ]);

    revalidatePath("/");
    revalidatePath("/sessions", "layout");
    return { success: true, sessionId: session.id };
  } catch (cause) {
    console.error("saveTrainingRecord", cause);
    return { success: false, error: "No se pudo guardar la sesión." };
  }
}
