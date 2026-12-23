"use server";

import { database } from "@repo/database";
import {
  isPhysicalTestKind,
  type PhysicalTestKind,
  testAttemptsError,
} from "@repo/database/physical-tests";
import {
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { isCivilDate } from "./url";

const resultSchema = z.object({
  playerId: z.string().min(1),
  kind: z.custom<PhysicalTestKind>(isPhysicalTestKind),
  date: z.string().refine(isCivilDate),
  attempts: z.array(z.number()),
});

export type PhysicalTestActionResult =
  | { success: true }
  | { success: false; error: string };

export async function savePhysicalTestResult(input: {
  playerId: string;
  kind: PhysicalTestKind;
  date: string;
  attempts: number[];
}): Promise<PhysicalTestActionResult> {
  try {
    const parsed = resultSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Resultado no válido." };
    }
    const { playerId, kind, date, attempts } = parsed.data;
    const attemptsError = testAttemptsError(kind, attempts);
    if (attemptsError) {
      return { success: false, error: attemptsError };
    }

    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "No hay un equipo activo." };
    }

    const timeZone = staffContext.activeTeam.timezone || "Europe/Madrid";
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
      select: { id: true },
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
