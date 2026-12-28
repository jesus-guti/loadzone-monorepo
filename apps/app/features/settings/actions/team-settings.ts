"use server";

import { database, Prisma } from "@repo/database";
import { ensureBaseFormTemplates } from "@repo/database/bootstrap";
import { buildObjectKey, deleteObject, uploadImage } from "@repo/storage";
import {
  deleteOrgPwaIcons,
  orgPwaIconsEnabled,
  publishOrgPwaIcons,
} from "@repo/storage/pwa-icon-publish";
import { UserFacingError } from "@repo/user-facing-error";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionFailure } from "@/lib/action-failure";
import {
  ACTIVE_TEAM_COOKIE_NAME,
  getCurrentStaffContext,
} from "@/lib/auth-context";
import { blankToNull } from "@/lib/blank-to-null";
import { optionalFormEntry } from "@/lib/optional-form-entry";
import { teamTimezoneSchema } from "@/lib/team-timezone";
import {
  DEFAULT_NEW_TEAM_WELLNESS_LIMITS,
  parseWellnessLimits,
} from "@/lib/wellness-limits";
import { parseAgeBandPolicyFromFormData } from "../lib/age-band-policy-form";
import { parseReminderConsentPolicyFromFormData } from "../lib/reminder-consent-policy-form";

const settingsSchema = z.object({
  category: z.string().max(100).nullish(),
  timezone: teamTimezoneSchema,
  preSessionReminderMinutes: z.coerce.number().int().min(0).max(1440),
  postSessionReminderMinutes: z.coerce.number().int().min(0).max(1440),
  preFormTemplateId: z.string().optional(),
  postFormTemplateId: z.string().optional(),
  wellness_recovery: z.coerce.number().int().min(0).max(10).optional(),
  wellness_energy: z.coerce.number().int().min(1).max(5).optional(),
  wellness_soreness: z.coerce.number().int().min(1).max(5).optional(),
  wellness_sleepHours: z.coerce.number().int().min(0).max(24).optional(),
  wellness_sleepQuality: z.coerce.number().int().min(1).max(5).optional(),
});
const createTeamSchema = z.object({
  name: z
    .string()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(100),
  category: z.string().max(100).optional(),
  timezone: teamTimezoneSchema,
});

type ClubBrandingResult = {
  success: boolean;
  error?: string;
  logoUrl?: string | null;
};

function readCheckbox(formData: FormData, key: string): boolean {
  const raw = formData.get(key);
  return raw === "on" || raw === "true" || raw === "1";
}

function getTeamSettingsFormPayload(formData: FormData) {
  return {
    category: blankToNull(formData.get("category")),
    timezone: formData.get("timezone"),
    preSessionReminderMinutes: formData.get("preSessionReminderMinutes"),
    postSessionReminderMinutes: formData.get("postSessionReminderMinutes"),
    preFormTemplateId: formData.get("preFormTemplateId") ?? undefined,
    postFormTemplateId: formData.get("postFormTemplateId") ?? undefined,
    wellness_recovery: optionalFormEntry(formData.get("wellness_recovery")),
    wellness_energy: optionalFormEntry(formData.get("wellness_energy")),
    wellness_soreness: optionalFormEntry(formData.get("wellness_soreness")),
    wellness_sleepHours: optionalFormEntry(formData.get("wellness_sleepHours")),
    wellness_sleepQuality: optionalFormEntry(
      formData.get("wellness_sleepQuality")
    ),
  };
}

export async function updateTeamSettings(formData: FormData): Promise<void> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    throw new Error("Equipo no encontrado");
  }
  const activeTeamId = staffContext.activeTeam.id;

  const parsed = settingsSchema.safeParse(getTeamSettingsFormPayload(formData));

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Datos no válidos");
  }

  const useClubAgeBandDefaults = readCheckbox(formData, "age_useClubDefaults");
  let ageBandPolicyValue: Prisma.InputJsonValue | typeof Prisma.DbNull =
    Prisma.DbNull;

  if (!useClubAgeBandDefaults) {
    const ageBandParsed = parseAgeBandPolicyFromFormData(formData);
    if (!ageBandParsed.success) {
      throw new Error(ageBandParsed.error);
    }
    ageBandPolicyValue = ageBandParsed.policy as Prisma.InputJsonValue;
  }

  const reminderConsentParsed =
    parseReminderConsentPolicyFromFormData(formData);
  if (!reminderConsentParsed.success) {
    throw new Error(reminderConsentParsed.error);
  }

  const wellnessLimitsPayload = parseWellnessLimits({
    recovery: parsed.data.wellness_recovery ?? null,
    energy: parsed.data.wellness_energy ?? null,
    soreness: parsed.data.wellness_soreness ?? null,
    sleepHours: parsed.data.wellness_sleepHours ?? null,
    sleepQuality: parsed.data.wellness_sleepQuality ?? null,
  });

  if (wellnessLimitsPayload === null) {
    throw new Error("Límites de wellness no válidos");
  }

  await ensureBaseFormTemplates();

  await database.$transaction(async (transaction) => {
    await transaction.team.update({
      where: { id: activeTeamId },
      data: {
        category: parsed.data.category,
        timezone: parsed.data.timezone,
        preSessionReminderMinutes: parsed.data.preSessionReminderMinutes,
        postSessionReminderMinutes: parsed.data.postSessionReminderMinutes,
        wellnessLimits: wellnessLimitsPayload as Prisma.InputJsonValue,
        ageBandPolicy: ageBandPolicyValue,
        reminderConsentPolicy:
          reminderConsentParsed.policy as Prisma.InputJsonValue,
      },
    });

    await transaction.formAssignment.deleteMany({
      where: {
        teamId: activeTeamId,
        teamSessionId: null,
      },
    });

    const assignments = [
      parsed.data.preFormTemplateId
        ? {
            teamId: activeTeamId,
            templateId: parsed.data.preFormTemplateId,
            fillMoment: "PRE_SESSION" as const,
          }
        : null,
      parsed.data.postFormTemplateId
        ? {
            teamId: activeTeamId,
            templateId: parsed.data.postFormTemplateId,
            fillMoment: "POST_SESSION" as const,
          }
        : null,
    ].filter((assignment) => assignment !== null);

    if (assignments.length > 0) {
      await transaction.formAssignment.createMany({
        data: assignments,
      });
    }
  });

  revalidatePath("/settings/equipo");
  revalidatePath("/settings/wellness");
  revalidatePath("/settings/politicas");
  revalidatePath("/settings");
  revalidatePath("/");
  redirect("/settings/equipo");
}

export async function createTeamFromSettings(
  formData: FormData
): Promise<void> {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.canCreateTeam && staffContext.club)) {
    throw new Error("No tienes permisos para crear equipos.");
  }
  const clubId = staffContext.club.id;

  const parsed = createTeamSchema.safeParse({
    name: formData.get("name"),
    category: formData.get("category") ?? undefined,
    timezone: formData.get("timezone"),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Datos no válidos");
  }

  await ensureBaseFormTemplates();

  const [existingTeams, preTemplate, postTemplate] = await Promise.all([
    database.team.findMany({
      where: {
        clubId,
      },
      select: {
        name: true,
      },
    }),
    database.formTemplate.findUnique({
      where: { code: "system-wellness-pre" },
      select: { id: true },
    }),
    database.formTemplate.findUnique({
      where: { code: "system-rpe-post" },
      select: { id: true },
    }),
  ]);
  const trimmedName = parsed.data.name.trim();
  const existingNames = new Set(
    existingTeams.map((team) => team.name.trim().toLocaleLowerCase("es"))
  );
  let teamName = trimmedName;
  let suffix = 2;

  while (existingNames.has(teamName.toLocaleLowerCase("es"))) {
    teamName = `${trimmedName} ${suffix}`;
    suffix += 1;
  }

  const defaultAssignments: Array<{
    fillMoment: "PRE_SESSION" | "POST_SESSION";
    templateId: string;
  }> = [];

  if (preTemplate) {
    defaultAssignments.push({
      templateId: preTemplate.id,
      fillMoment: "PRE_SESSION",
    });
  }

  if (postTemplate) {
    defaultAssignments.push({
      templateId: postTemplate.id,
      fillMoment: "POST_SESSION",
    });
  }

  const createdTeam = await database.team.create({
    data: {
      clubId,
      name: teamName,
      category:
        parsed.data.category && parsed.data.category.length > 0
          ? parsed.data.category
          : null,
      timezone: parsed.data.timezone,
      preSessionReminderMinutes: 120,
      postSessionReminderMinutes: 30,
      wellnessLimits: DEFAULT_NEW_TEAM_WELLNESS_LIMITS as Prisma.InputJsonValue,
      forms: {
        create: defaultAssignments,
      },
    },
    select: { id: true },
  });

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_TEAM_COOKIE_NAME, createdTeam.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/settings/equipo");
  revalidatePath("/settings");
  revalidatePath("/");
  redirect("/settings/equipo");
}

async function discardClubLogo(clubId: string, logoUrl: string): Promise<void> {
  const deletions = [deleteObject(logoUrl)];
  if (orgPwaIconsEnabled()) {
    deletions.push(
      deleteOrgPwaIcons({ kind: "club", entityId: clubId, logoUrl })
    );
  }
  for (const deletion of await Promise.allSettled(deletions)) {
    if (deletion.status === "rejected") {
      console.error("Could not delete a discarded club logo", deletion.reason);
    }
  }
}

export async function updateClubBranding(
  formData: FormData
): Promise<ClubBrandingResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.canCreateTeam && staffContext.club)) {
      throw new UserFacingError("No tienes permisos para editar el club.");
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new UserFacingError("Selecciona una imagen válida.");
    }

    const logoBytes = Buffer.from(await file.arrayBuffer());

    const currentClub = await database.club.findUnique({
      where: { id: staffContext.club.id },
      select: {
        id: true,
        logoUrl: true,
      },
    });

    if (!currentClub) {
      throw new UserFacingError("Club no encontrado.");
    }

    const imageUpload = await uploadImage({
      file,
      objectKey: buildObjectKey({
        target: "club",
        entityId: currentClub.id,
        fileName: file.name || `${staffContext.club.name}.webp`,
      }),
    });

    if (orgPwaIconsEnabled()) {
      try {
        await publishOrgPwaIcons(
          {
            kind: "club",
            entityId: currentClub.id,
            logoUrl: imageUpload.url,
          },
          logoBytes
        );
      } catch (error) {
        await discardClubLogo(currentClub.id, imageUpload.url);
        throw error;
      }
    }

    await database.club.update({
      where: { id: currentClub.id },
      data: {
        logoUrl: imageUpload.url,
      },
    });

    if (currentClub.logoUrl) {
      await discardClubLogo(currentClub.id, currentClub.logoUrl);
    }

    revalidatePath("/settings/club");
    revalidatePath("/settings");
    revalidatePath("/");

    return {
      success: true,
      logoUrl: imageUpload.url,
    };
  } catch (error) {
    return actionFailure(
      error,
      "updateClubBranding",
      "No se pudo actualizar el logo del club."
    );
  }
}

export async function clearClubBrandingLogo(): Promise<ClubBrandingResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!(staffContext?.canCreateTeam && staffContext.club)) {
      throw new UserFacingError("No tienes permisos para editar el club.");
    }

    const currentClub = await database.club.findUnique({
      where: { id: staffContext.club.id },
      select: {
        id: true,
        logoUrl: true,
      },
    });

    if (!currentClub) {
      throw new UserFacingError("Club no encontrado.");
    }

    await database.club.update({
      where: { id: currentClub.id },
      data: {
        logoUrl: null,
      },
    });

    if (currentClub.logoUrl) {
      await discardClubLogo(currentClub.id, currentClub.logoUrl);
    }

    revalidatePath("/settings/club");
    revalidatePath("/settings");
    revalidatePath("/");

    return {
      success: true,
      logoUrl: null,
    };
  } catch (error) {
    return actionFailure(
      error,
      "clearClubBrandingLogo",
      "No se pudo quitar el logo del club."
    );
  }
}
