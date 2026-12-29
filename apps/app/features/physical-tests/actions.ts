"use server";

import { database } from "@repo/database";
import {
  isPhysicalTestKind,
  type PhysicalTestKind,
  testAttemptsError,
} from "@repo/database/physical-tests";
import {
  addCivilDays,
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import { fromWallClock } from "@repo/database/team-time";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

const resultSchema = z.object({
  sessionId: z.string().min(1),
  date: z.string().min(1),
  playerId: z.string().min(1),
  kind: z.custom<PhysicalTestKind>(isPhysicalTestKind),
  attempts: z.array(z.number()),
});

export type PhysicalTestActionResult =
  | { success: true }
  | { success: false; error: string };

export async function savePhysicalTestResult(input: {
  sessionId: string;
  date: string;
  playerId: string;
  kind: PhysicalTestKind;
  attempts: number[];
}): Promise<PhysicalTestActionResult> {
  try {
    const parsed = resultSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Resultado no válido." };
    }
    const { sessionId, date, playerId, kind, attempts } = parsed.data;
    const attemptsError = testAttemptsError(kind, attempts);
    if (attemptsError) {
      return { success: false, error: attemptsError };
    }

    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "No hay un equipo activo." };
    }

    const session = await database.teamSession.findFirst({
      where: {
        id: sessionId,
        teamId: staffContext.activeTeam.id,
        status: { not: "CANCELLED" },
        physicalTests: { some: { kind } },
      },
      select: { startsAt: true },
    });
    if (!session) {
      return { success: false, error: "Sesión no encontrada." };
    }

    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
    if (toCivilDateString(session.startsAt, timeZone) !== date) {
      return {
        success: false,
        error: "La sesión ha cambiado de día. Recarga la página.",
      };
    }
    if (date > toCivilDateString(new Date(), timeZone)) {
      return { success: false, error: "La fecha no puede ser futura." };
    }

    const player = await database.player.findFirst({
      where: {
        id: playerId,
        teamId: staffContext.activeTeam.id,
        isArchived: false,
      },
      select: { id: true },
    });
    if (!player) {
      return { success: false, error: "Jugador no encontrado." };
    }

    const key = { playerId, kind, date: civilDateToUtcMidnight(date) };
    if (attempts.length === 0) {
      await database.physicalTestResult.deleteMany({ where: key });
    } else {
      await database.physicalTestResult.upsert({
        where: { playerId_kind_date: key },
        create: { ...key, attempts },
        update: { attempts },
      });
    }

    revalidatePath("/tests");
    revalidatePath(`/players/${playerId}`);
    revalidatePath(`/sessions/${sessionId}`);
    return { success: true };
  } catch (cause) {
    console.error("savePhysicalTestResult", cause);
    return {
      success: false,
      error: "No se pudo guardar. Vuelve a intentarlo.",
    };
  }
}

const sessionTestSchema = z.object({
  sessionId: z.string().min(1),
  kind: z.custom<PhysicalTestKind>(isPhysicalTestKind),
  planned: z.boolean(),
});

async function wouldOrphanResults({
  teamId,
  sessionId,
  day,
  timeZone,
  kind,
}: {
  teamId: string;
  sessionId: string;
  day: string;
  timeZone: string;
  kind: PhysicalTestKind;
}): Promise<boolean> {
  const [result, otherSession] = await Promise.all([
    database.physicalTestResult.findFirst({
      where: {
        kind,
        date: civilDateToUtcMidnight(day),
        player: { teamId, isArchived: false },
      },
      select: { id: true },
    }),
    database.teamSession.findFirst({
      where: {
        id: { not: sessionId },
        teamId,
        status: { not: "CANCELLED" },
        startsAt: {
          gte: fromWallClock(`${day}T00:00`, timeZone),
          lt: fromWallClock(`${addCivilDays(day, 1)}T00:00`, timeZone),
        },
        physicalTests: { some: { kind } },
      },
      select: { id: true },
    }),
  ]);
  return result !== null && otherSession === null;
}

/** Plans a test in a Session, or takes it out. Safe to repeat. */
export async function setSessionTest(input: {
  sessionId: string;
  kind: PhysicalTestKind;
  planned: boolean;
}): Promise<PhysicalTestActionResult> {
  try {
    const parsed = sessionTestSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Test no válido." };
    }
    const { sessionId, kind, planned } = parsed.data;

    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "No hay un equipo activo." };
    }
    const session = await database.teamSession.findFirst({
      where: { id: sessionId, teamId: staffContext.activeTeam.id },
      select: { startsAt: true },
    });
    if (!session) {
      return { success: false, error: "Sesión no encontrada." };
    }

    const key = { teamSessionId: sessionId, kind };
    if (planned) {
      await database.sessionPhysicalTest.upsert({
        where: { teamSessionId_kind: key },
        create: key,
        update: {},
      });
    } else {
      const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
      const orphans = await wouldOrphanResults({
        teamId: staffContext.activeTeam.id,
        sessionId,
        day: toCivilDateString(session.startsAt, timeZone),
        timeZone,
        kind,
      });
      if (orphans) {
        return {
          success: false,
          error: "Borra antes sus resultados para quitar este test.",
        };
      }
      await database.sessionPhysicalTest.deleteMany({ where: key });
    }

    revalidatePath("/tests");
    revalidatePath("/sessions", "layout");
    return { success: true };
  } catch (cause) {
    console.error("setSessionTest", cause);
    return {
      success: false,
      error: "No se pudo guardar. Vuelve a intentarlo.",
    };
  }
}
