"use server";

import { database } from "@repo/database";
import {
  PRESET_CODES,
  questionnaireDraftSchema,
} from "@repo/database/check-in-questionnaire";
import {
  publishQuestionnaireVersion,
  QuestionnaireDraftError,
} from "@repo/database/check-in-questionnaire-store";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";

const publishInputSchema = z.object({
  draft: questionnaireDraftSchema,
  presetCode: z.enum(PRESET_CODES).nullable().optional(),
});

export type PublishQuestionnaireResult =
  | { success: true; versionNumber: number }
  | { success: false; error: string };

/**
 * Publishes the staff edit as a new immutable Questionnaire Version and makes it
 * live for the active Team. Days already submitted stay on their Version.
 */
export async function publishCheckInQuestionnaire(
  input: unknown
): Promise<PublishQuestionnaireResult> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    return { success: false, error: "Equipo no encontrado." };
  }
  const parsed = publishInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: "El cuestionario no es válido." };
  }
  try {
    const result = await database.$transaction((tx) =>
      publishQuestionnaireVersion(tx, {
        teamId: staffContext.activeTeam?.id ?? "",
        draft: parsed.data.draft,
        presetCode: parsed.data.presetCode ?? null,
        publishedByUserId: staffContext.user.id,
      })
    );
    revalidatePath("/settings/wellness");
    revalidatePath("/wellness");
    return { success: true, versionNumber: result.number };
  } catch (error) {
    if (error instanceof QuestionnaireDraftError) {
      return {
        success: false,
        error: error.issues[0] ?? "Revisa el cuestionario.",
      };
    }
    return {
      success: false,
      error: "No se pudo publicar. Inténtalo de nuevo.",
    };
  }
}
