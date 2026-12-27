"use server";

import { database } from "@repo/database";
import { UserFacingError } from "@repo/user-facing-error";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { actionFailure } from "@/lib/action-failure";
import {
  ACTIVE_SEASON_COOKIE_NAME,
  getCurrentStaffContext,
} from "@/lib/auth-context";
import { createSeasonSchema } from "../lib/create-season-schema";
import { parseCivilDate } from "../lib/season-cycle";

async function getTeamId(): Promise<string> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    throw new UserFacingError("Equipo no encontrado");
  }
  return staffContext.activeTeam.id;
}

async function persistSeason(formData: FormData): Promise<void> {
  const parsed = createSeasonSchema.safeParse({
    name: formData.get("name"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    preSeasonEnd: formData.get("preSeasonEnd"),
  });

  if (!parsed.success) {
    throw new UserFacingError(
      parsed.error.issues[0]?.message ?? "Datos no válidos."
    );
  }

  const teamId = await getTeamId();
  const startDate = parseCivilDate(parsed.data.startDate);
  const endDate = parseCivilDate(parsed.data.endDate);
  const preSeasonEnd = parseCivilDate(parsed.data.preSeasonEnd);
  if (!(startDate && endDate && preSeasonEnd)) {
    throw new UserFacingError("Fechas no válidas.");
  }

  const season = await database.season.create({
    data: {
      name: parsed.data.name,
      startDate,
      endDate,
      preSeasonEnd,
      teamId,
    },
    select: { id: true },
  });

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_SEASON_COOKIE_NAME, season.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/wellness");
  revalidatePath("/");
}

export async function createSeason(
  _prev: { success: boolean; error?: string },
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  try {
    await persistSeason(formData);
  } catch (error) {
    return actionFailure(error, "createSeason", "Error al crear temporada.");
  }

  redirect("/wellness");
}

export async function deleteSeason(seasonId: string): Promise<void> {
  const teamId = await getTeamId();

  await database.season.delete({
    where: { id: seasonId, teamId },
  });

  revalidatePath("/seasons");
  revalidatePath("/");
}
