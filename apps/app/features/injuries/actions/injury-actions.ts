"use server";

import { database } from "@repo/database";
import { BODY_REGION_IDS } from "@repo/database/body-region-catalog";
import { changePlayerInjuries } from "@repo/database/change-player-injuries";
import {
  injuryNotDeletedWhere,
  softDeleteInjuryRecord,
} from "@repo/database/injury-visibility";
import {
  civilDateToUtcMidnight,
  compareCivilDates,
} from "@repo/database/recoverable-streak";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionFailure } from "@/lib/action-failure";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { blankToNull } from "@/lib/blank-to-null";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

export type InjuryActionResult = {
  success: boolean;
  error?: string;
  injuryId?: string;
};

const CIVIL_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");

const bodyRegionIdSchema = z.enum(BODY_REGION_IDS);

const regionIdsSchema = z
  .array(bodyRegionIdSchema)
  .min(1, "Selecciona al menos una zona");

const createInjurySchema = z.object({
  playerId: z.string().min(1),
  startDate: CIVIL_DATE,
  cause: z.string().trim().min(1, "La causa es obligatoria").max(500),
  regionDetail: z.string().trim().max(1000).optional(),
  regionIds: regionIdsSchema,
  painAlertId: z.string().min(1).optional(),
});

const painAlertIdSchema = z.object({
  painAlertId: z.string().min(1),
});

const updateInjurySchema = z.object({
  injuryId: z.string().min(1),
  startDate: CIVIL_DATE,
  cause: z.string().trim().min(1, "La causa es obligatoria").max(500),
  regionDetail: z.string().trim().max(1000).nullish(),
  regionIds: regionIdsSchema,
});

const closeInjurySchema = z.object({
  injuryId: z.string().min(1),
  endDate: CIVIL_DATE,
});

const reopenInjurySchema = z.object({
  injuryId: z.string().min(1),
});

const deleteInjurySchema = z.object({
  injuryId: z.string().min(1),
});

function parseRegionIds(raw: FormDataEntryValue | null): string[] {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return [];
  }
}

function optionalDetail(value: string | undefined): string | null | undefined {
  if (value === undefined) {
    return;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function revalidateInjuryPaths(playerId: string): void {
  revalidatePath(`/players/${playerId}`);
  revalidatePath(`/players/${playerId}/edit`);
  revalidatePath("/injuries");
  revalidatePath("/players");
}

export async function createInjury(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const painAlertRaw = formData.get("painAlertId");
    const parsed = createInjurySchema.safeParse({
      playerId: formData.get("playerId"),
      startDate: formData.get("startDate"),
      cause: formData.get("cause"),
      regionDetail: formData.get("regionDetail") ?? undefined,
      regionIds: parseRegionIds(formData.get("regionIds")),
      painAlertId:
        typeof painAlertRaw === "string" && painAlertRaw.length > 0
          ? painAlertRaw
          : undefined,
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos.",
      };
    }

    const teamId = staffContext.activeTeam.id;
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);

    const player = await database.player.findFirst({
      where: {
        id: parsed.data.playerId,
        teamId,
        isArchived: false,
      },
      select: { id: true },
    });

    if (!player) {
      return { success: false, error: "Jugador no encontrado." };
    }

    const { painAlertId } = parsed.data;
    const injury = await changePlayerInjuries(
      database,
      { id: player.id, timeZone },
      async (tx) => {
        const createdInjury = await tx.injury.create({
          data: {
            playerId: player.id,
            teamId,
            startDate: civilDateToUtcMidnight(parsed.data.startDate),
            cause: parsed.data.cause,
            regionDetail: optionalDetail(parsed.data.regionDetail) ?? null,
            createdByUserId: staffContext.user.id,
            regions: {
              create: parsed.data.regionIds.map((regionId) => ({ regionId })),
            },
          },
          select: { id: true },
        });
        if (painAlertId) {
          const { count } = await tx.painAlert.updateMany({
            where: {
              id: painAlertId,
              teamId,
              playerId: player.id,
              promotedInjuryId: null,
              dismissedAt: null,
            },
            data: { promotedInjuryId: createdInjury.id },
          });
          if (count !== 1) {
            throw new Error("Could not link the pain alert to the new injury.");
          }
        }
        return createdInjury;
      }
    );
    revalidateInjuryPaths(player.id);

    return { success: true, injuryId: injury.id };
  } catch (error) {
    return actionFailure(
      error,
      "createInjury",
      "No se pudo guardar la lesión."
    );
  }
}

export async function updateInjury(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = updateInjurySchema.safeParse({
      injuryId: formData.get("injuryId"),
      startDate: formData.get("startDate"),
      cause: formData.get("cause"),
      regionDetail: blankToNull(formData.get("regionDetail")),
      regionIds: parseRegionIds(formData.get("regionIds")),
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos.",
      };
    }

    const teamId = staffContext.activeTeam.id;
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);

    const existing = await database.injury.findFirst({
      where: { id: parsed.data.injuryId, teamId, ...injuryNotDeletedWhere },
      select: { id: true, playerId: true, endDate: true },
    });

    if (!existing) {
      return { success: false, error: "No tienes acceso a esta lesión." };
    }

    if (existing.endDate) {
      const endYmd = existing.endDate.toISOString().slice(0, 10);
      if (compareCivilDates(parsed.data.startDate, endYmd) > 0) {
        return {
          success: false,
          error: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        };
      }
    }

    const startDate = civilDateToUtcMidnight(parsed.data.startDate);
    await changePlayerInjuries(
      database,
      { id: existing.playerId, timeZone },
      (tx) =>
        tx.injury.update({
          where: {
            id: existing.id,
            teamId,
            ...injuryNotDeletedWhere,
            OR: [{ endDate: null }, { endDate: { gte: startDate } }],
          },
          data: {
            startDate,
            cause: parsed.data.cause,
            regionDetail: parsed.data.regionDetail,
            regions: {
              deleteMany: {},
              create: parsed.data.regionIds.map((regionId) => ({ regionId })),
            },
          },
        })
    );
    revalidateInjuryPaths(existing.playerId);

    return { success: true, injuryId: existing.id };
  } catch (error) {
    return actionFailure(
      error,
      "updateInjury",
      "No se pudo actualizar la lesión."
    );
  }
}

export async function closeInjury(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = closeInjurySchema.safeParse({
      injuryId: formData.get("injuryId"),
      endDate: formData.get("endDate"),
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos.",
      };
    }

    const teamId = staffContext.activeTeam.id;
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);

    const existing = await database.injury.findFirst({
      where: { id: parsed.data.injuryId, teamId, ...injuryNotDeletedWhere },
      select: { id: true, playerId: true, startDate: true },
    });

    if (!existing) {
      return { success: false, error: "No tienes acceso a esta lesión." };
    }

    const startYmd = existing.startDate.toISOString().slice(0, 10);
    if (compareCivilDates(parsed.data.endDate, startYmd) < 0) {
      return {
        success: false,
        error: "La fecha de fin no puede ser anterior a la de inicio.",
      };
    }

    const endDate = civilDateToUtcMidnight(parsed.data.endDate);
    await changePlayerInjuries(
      database,
      { id: existing.playerId, timeZone },
      (tx) =>
        tx.injury.update({
          where: {
            id: existing.id,
            teamId,
            ...injuryNotDeletedWhere,
            startDate: { lte: endDate },
          },
          data: { endDate },
        })
    );
    revalidateInjuryPaths(existing.playerId);

    return { success: true, injuryId: existing.id };
  } catch (error) {
    return actionFailure(
      error,
      "closeInjury",
      "No se pudo dar de alta la lesión."
    );
  }
}

export async function reopenInjury(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = reopenInjurySchema.safeParse({
      injuryId: formData.get("injuryId"),
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos.",
      };
    }

    const teamId = staffContext.activeTeam.id;
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);

    const existing = await database.injury.findFirst({
      where: { id: parsed.data.injuryId, teamId, ...injuryNotDeletedWhere },
      select: { id: true, playerId: true },
    });

    if (!existing) {
      return { success: false, error: "No tienes acceso a esta lesión." };
    }

    await changePlayerInjuries(
      database,
      { id: existing.playerId, timeZone },
      (tx) =>
        tx.injury.update({
          where: { id: existing.id, teamId, ...injuryNotDeletedWhere },
          data: { endDate: null },
        })
    );
    revalidateInjuryPaths(existing.playerId);

    return { success: true, injuryId: existing.id };
  } catch (error) {
    return actionFailure(
      error,
      "reopenInjury",
      "No se pudo reabrir la lesión."
    );
  }
}

export async function deleteInjury(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = deleteInjurySchema.safeParse({
      injuryId: formData.get("injuryId"),
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Datos no válidos.",
      };
    }

    const teamId = staffContext.activeTeam.id;
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);

    const existing = await database.injury.findFirst({
      where: { id: parsed.data.injuryId, teamId, ...injuryNotDeletedWhere },
      select: { id: true, playerId: true },
    });

    if (!existing) {
      return { success: false, error: "No tienes acceso a esta lesión." };
    }

    await changePlayerInjuries(
      database,
      { id: existing.playerId, timeZone },
      (tx) => softDeleteInjuryRecord(tx, existing.id)
    );
    revalidateInjuryPaths(existing.playerId);

    return { success: true, injuryId: existing.id };
  } catch (error) {
    return actionFailure(
      error,
      "deleteInjury",
      "No se pudo eliminar la lesión."
    );
  }
}

/**
 * Archive an open Pain Alert without creating an Injury. Undo via restorePainAlert.
 */
export async function dismissPainAlert(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = painAlertIdSchema.safeParse({
      painAlertId: formData.get("painAlertId"),
    });
    if (!parsed.success) {
      return { success: false, error: "Datos no válidos." };
    }

    const teamId = staffContext.activeTeam.id;
    const updated = await database.painAlert.updateMany({
      where: {
        id: parsed.data.painAlertId,
        teamId,
        promotedInjuryId: null,
        dismissedAt: null,
      },
      data: { dismissedAt: new Date() },
    });

    if (updated.count === 0) {
      return { success: false, error: "Aviso no encontrado o ya resuelto." };
    }

    const alert = await database.painAlert.findFirst({
      where: { id: parsed.data.painAlertId, teamId },
      select: { playerId: true },
    });
    if (alert) {
      revalidateInjuryPaths(alert.playerId);
    } else {
      revalidatePath("/injuries");
    }

    return { success: true };
  } catch {
    return { success: false, error: "No se pudo descartar el aviso." };
  }
}

export async function restorePainAlert(
  _prev: InjuryActionResult,
  formData: FormData
): Promise<InjuryActionResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: "Equipo no encontrado." };
    }

    const parsed = painAlertIdSchema.safeParse({
      painAlertId: formData.get("painAlertId"),
    });
    if (!parsed.success) {
      return { success: false, error: "Datos no válidos." };
    }

    const teamId = staffContext.activeTeam.id;
    const updated = await database.painAlert.updateMany({
      where: {
        id: parsed.data.painAlertId,
        teamId,
        promotedInjuryId: null,
        dismissedAt: { not: null },
      },
      data: { dismissedAt: null },
    });

    if (updated.count === 0) {
      return { success: false, error: "No se pudo deshacer." };
    }

    const alert = await database.painAlert.findFirst({
      where: { id: parsed.data.painAlertId, teamId },
      select: { playerId: true },
    });
    if (alert) {
      revalidateInjuryPaths(alert.playerId);
    } else {
      revalidatePath("/injuries");
    }

    return { success: true };
  } catch {
    return { success: false, error: "No se pudo restaurar el aviso." };
  }
}
