"use server";

import { database } from "@repo/database";
import type { AttendanceStatus } from "@repo/database";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";
import {
  buildDuplicateDraft,
  buildQuickSessionDraft,
} from "../quick-session";

type ActionResult = {
  success: boolean;
  error?: string;
  sessionId?: string;
};

const createSessionSchema = z.object({
  type: z.enum(["TRAINING", "MATCH"]),
  startsAt: z.string().min(1),
});

const duplicateSessionSchema = z.object({
  sourceSessionId: z.string().min(1),
  startsAt: z.string().min(1),
});

function toDraftStart(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function createSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam || !staffContext.club) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = createSessionSchema.safeParse({
      type: formData.get("type"),
      startsAt: formData.get("startsAt"),
    });
    const startsAt = parsed.success ? toDraftStart(parsed.data.startsAt) : null;
    if (!parsed.success || !startsAt) {
      return { success: false, error: "Elige el tipo y la hora." };
    }

    const draft = buildQuickSessionDraft(parsed.data.type, startsAt);
    const team = staffContext.activeTeam;
    const created = await database.teamSession.create({
      data: {
        clubId: staffContext.club.id,
        teamId: team.id,
        title: draft.title,
        type: draft.type,
        visibility: "TEAM_PRIVATE",
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        timezone: team.timezone,
        preReminderMinutes: team.preSessionReminderMinutes,
        postReminderMinutes: team.postSessionReminderMinutes,
        createdByMembershipId: staffContext.membershipId,
      },
      select: { id: true },
    });

    revalidatePath("/sessions");
    return { success: true, sessionId: created.id };
  } catch {
    return { success: false, error: "Error al crear la sesión." };
  }
}

/** Calendar drag: copy type, title and time of a session onto another day. */
export async function duplicateSession(input: {
  sourceSessionId: string;
  startsAt: string;
}): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam || !staffContext.club) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = duplicateSessionSchema.safeParse(input);
    const startsAt = parsed.success ? toDraftStart(parsed.data.startsAt) : null;
    if (!parsed.success || !startsAt) {
      return { success: false, error: "Datos no válidos" };
    }

    const source = await database.teamSession.findFirst({
      where: {
        id: parsed.data.sourceSessionId,
        teamId: staffContext.activeTeam.id,
      },
      select: { type: true, title: true },
    });
    if (!source) {
      return { success: false, error: "No se puede duplicar esta sesión." };
    }

    const team = staffContext.activeTeam;
    const draft = buildDuplicateDraft(
      { type: source.type, title: source.title },
      startsAt
    );
    const created = await database.teamSession.create({
      data: {
        clubId: staffContext.club.id,
        teamId: team.id,
        title: draft.title,
        type: draft.type,
        visibility: "TEAM_PRIVATE",
        startsAt: draft.startsAt,
        endsAt: draft.endsAt,
        timezone: team.timezone,
        preReminderMinutes: team.preSessionReminderMinutes,
        postReminderMinutes: team.postSessionReminderMinutes,
        createdByMembershipId: staffContext.membershipId,
      },
      select: { id: true },
    });

    revalidatePath("/sessions");
    return { success: true, sessionId: created.id };
  } catch {
    return { success: false, error: "Error al duplicar la sesión." };
  }
}


const updateSessionSchema = z
  .object({
    sessionId: z.string().min(1),
    title: z.string().min(2).max(100),
    type: z.enum(["TRAINING", "MATCH", "RECOVERY", "OTHER"]),
    visibility: z.enum(["TEAM_PRIVATE", "CLUB_SHARED"]),
    location: z.string().max(150).optional(),
    notes: z.string().max(1000).optional(),
    startsAt: z.string().min(1),
    endsAt: z.string().min(1),
    preReminderMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    postReminderMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    scope: z.enum(["instance", "futureAndCurrent"]).default("instance"),
  })
  .refine(
    (data) =>
      new Date(data.startsAt).getTime() < new Date(data.endsAt).getTime(),
    {
      message: "La sesión debe terminar después de empezar.",
      path: ["endsAt"],
    }
  );

export async function updateSession(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam || !staffContext.club) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = updateSessionSchema.safeParse({
      sessionId: formData.get("sessionId"),
      title: formData.get("title"),
      type: formData.get("type"),
      visibility: formData.get("visibility"),
      location: formData.get("location") || undefined,
      notes: formData.get("notes") || undefined,
      startsAt: formData.get("startsAt"),
      endsAt: formData.get("endsAt"),
      preReminderMinutes: formData.get("preReminderMinutes") || undefined,
      postReminderMinutes: formData.get("postReminderMinutes") || undefined,
      scope: formData.get("scope") || undefined,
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

    const startsAt = new Date(parsed.data.startsAt);
    const endsAt = new Date(parsed.data.endsAt);

    const sharedData = {
      title: parsed.data.title,
      type: parsed.data.type,
      visibility: parsed.data.visibility,
      location: parsed.data.location,
      notes: parsed.data.notes,
      preReminderMinutes: parsed.data.preReminderMinutes,
      postReminderMinutes: parsed.data.postReminderMinutes,
    };

    if (
      parsed.data.scope === "futureAndCurrent" &&
      session.seriesId
    ) {
      const offsetMs = startsAt.getTime() - session.startsAt.getTime();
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
          const newStart = new Date(entry.startsAt.getTime() + offsetMs);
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

    revalidatePath("/sessions");
    revalidatePath(`/sessions/${session.id}`);
    return { success: true, sessionId: session.id };
  } catch {
    return { success: false, error: "Error al actualizar la sesión." };
  }
}

export async function deleteSession(
  sessionId: string,
  scope: "instance" | "futureAndCurrent" = "instance"
): Promise<void> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam || !staffContext.club) {
    throw new Error("Equipo no encontrado");
  }

  const session = await database.teamSession.findFirst({
    where: {
      id: sessionId,
      teamId: staffContext.activeTeam.id,
    },
    select: { id: true, seriesId: true, startsAt: true },
  });

  if (!session) {
    throw new Error("Sesión no encontrada.");
  }

  if (scope === "futureAndCurrent" && session.seriesId) {
    await database.teamSession.deleteMany({
      where: {
        seriesId: session.seriesId,
        startsAt: { gte: session.startsAt },
      },
    });
  } else {
    await database.teamSession.delete({ where: { id: session.id } });
  }

  revalidatePath("/sessions");
}

export async function cancelSession(sessionId: string): Promise<void> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam || !staffContext.club) {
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

  revalidatePath("/sessions");
  revalidatePath(`/sessions/${session.id}`);
}

const attachExercisesSchema = z.object({
  sessionId: z.string().min(1),
  items: z.array(
    z.object({
      exerciseId: z.string().min(1),
      order: z.number().int().min(0),
      durationMinutesOverride: z
        .number()
        .int()
        .min(1)
        .max(600)
        .nullable()
        .optional(),
      notes: z.string().max(500).nullable().optional(),
    })
  ),
});

export async function attachExercises(input: {
  sessionId: string;
  items: Array<{
    exerciseId: string;
    order: number;
    durationMinutesOverride?: number | null;
    notes?: string | null;
  }>;
}): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam || !staffContext.club) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = attachExercisesSchema.safeParse(input);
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
      select: { id: true },
    });

    if (!session) {
      return { success: false, error: "Sesión no encontrada." };
    }

    await database.$transaction([
      database.sessionExercise.deleteMany({
        where: { teamSessionId: session.id },
      }),
      ...parsed.data.items.map((item, index) =>
        database.sessionExercise.create({
          data: {
            teamSessionId: session.id,
            exerciseId: item.exerciseId,
            order: index,
            durationMinutesOverride: item.durationMinutesOverride ?? null,
            notes: item.notes ?? null,
          },
        })
      ),
    ]);

    revalidatePath(`/sessions/${session.id}`);
    revalidatePath("/sessions");
    return { success: true, sessionId: session.id };
  } catch {
    return { success: false, error: "Error al asignar ejercicios." };
  }
}

const attendanceEntrySchema = z.object({
  playerId: z.string().min(1),
  status: z.enum(["PENDING", "PRESENT", "ABSENT", "LATE", "EXCUSED"]),
  minutesPlayed: z.number().int().min(0).max(240).nullable().optional(),
  startedMinute: z.number().int().min(0).max(240).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

const setAttendanceSchema = z.object({
  sessionId: z.string().min(1),
  entries: z.array(attendanceEntrySchema),
});

export async function setAttendance(input: {
  sessionId: string;
  entries: Array<{
    playerId: string;
    status: AttendanceStatus;
    minutesPlayed?: number | null;
    startedMinute?: number | null;
    notes?: string | null;
  }>;
}): Promise<ActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam || !staffContext.club) {
      return { success: false, error: "Equipo no encontrado" };
    }

    const parsed = setAttendanceSchema.safeParse(input);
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
      select: { id: true },
    });

    if (!session) {
      return { success: false, error: "Sesión no encontrada." };
    }

    const now = new Date();
    await database.$transaction(
      parsed.data.entries.map((entry) =>
        database.sessionAttendance.upsert({
          where: {
            teamSessionId_playerId: {
              teamSessionId: session.id,
              playerId: entry.playerId,
            },
          },
          create: {
            teamSessionId: session.id,
            playerId: entry.playerId,
            status: entry.status,
            minutesPlayed: entry.minutesPlayed ?? null,
            startedMinute: entry.startedMinute ?? null,
            notes: entry.notes ?? null,
            markedAt: now,
          },
          update: {
            status: entry.status,
            minutesPlayed: entry.minutesPlayed ?? null,
            startedMinute: entry.startedMinute ?? null,
            notes: entry.notes ?? null,
            markedAt: now,
          },
        })
      )
    );

    revalidatePath(`/sessions/${session.id}`);
    return { success: true, sessionId: session.id };
  } catch {
    return { success: false, error: "Error al guardar asistencia." };
  }
}
