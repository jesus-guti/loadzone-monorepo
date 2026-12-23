"use server";

import { database } from "@repo/database";
import {
  isPhysicalTestKind,
  type PhysicalTestKind,
  testValueError,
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
  value: z.number().nullable(),
});

export type SavePhysicalTestResult =
  | { success: true }
  | { success: false; error: string };

export async function savePhysicalTestResult(input: {
  playerId: string;
  kind: PhysicalTestKind;
  date: string;
  value: number | null;
}): Promise<SavePhysicalTestResult> {
  try {
    const parsed = resultSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Resultado no válido." };
    }
    const { playerId, kind, date, value } = parsed.data;
    const rangeError = value === null ? null : testValueError(kind, value);
    if (rangeError) {
      return { success: false, error: rangeError };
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
    if (value === null) {
      await database.physicalTestResult.deleteMany({ where: key });
    } else {
      await database.physicalTestResult.upsert({
        where: { playerId_kind_date: key },
        create: { ...key, value },
        update: { value },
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
