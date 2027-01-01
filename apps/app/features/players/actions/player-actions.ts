"use server";

import type { PlayerStatus } from "@repo/database";
import { database } from "@repo/database";
import {
  isPlayerStatusOverrideBlocked,
  playerHasActiveInjury,
} from "@repo/database/injury-status";
import type { PlayingPosition } from "@repo/database/playing-position";
import { optionalPlayingPositionSchema } from "@repo/database/playing-position";
import { toCivilDateString } from "@repo/database/recoverable-streak";
import type { PlayerReminderConsentState } from "@repo/database/reminder-consent";
import { optionalShirtNumberSchema } from "@repo/database/shirt-number";
import { buildObjectKey, uploadImage } from "@repo/storage";
import { UserFacingError } from "@repo/user-facing-error";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionFailure } from "@/lib/action-failure";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { blankToNull } from "@/lib/blank-to-null";
import { optionalFormEntry } from "@/lib/optional-form-entry";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type ActionResult = {
  success: boolean;
  error?: string;
};

type PhotoActionResult = ActionResult & {
  imageUrl?: string | null;
};

async function getStaffTeamContext(): Promise<{
  teamId: string;
  timeZone: string;
}> {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    throw new UserFacingError("Equipo no encontrado");
  }
  return {
    teamId: staffContext.activeTeam.id,
    timeZone: resolveTeamTimeZone(staffContext.activeTeam.timezone),
  };
}

async function getTeamId(): Promise<string> {
  const { teamId } = await getStaffTeamContext();
  return teamId;
}

const optionalDateOfBirth = z
  .string()
  .optional()
  .transform((value, ctx) => {
    if (!value || value.trim().length === 0) {
      return null;
    }
    if (!ISO_DATE_PATTERN.test(value)) {
      ctx.addIssue({
        code: "custom",
        message: "La fecha de nacimiento debe tener formato AAAA-MM-DD.",
      });
      return z.NEVER;
    }
    const date = new Date(`${value}T12:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      ctx.addIssue({
        code: "custom",
        message: "La fecha de nacimiento no es válida.",
      });
      return z.NEVER;
    }
    return date;
  });

const reminderConsentActionSchema = z.enum([
  "LEAVE",
  "GRANT_ASSISTED",
  "REVOKE_SUPERVISION",
  "CLEAR_TO_ELIGIBLE",
]);

const createPlayerSchema = z.object({
  name: z.string().min(1, "El nombre es obligatorio").max(100),
  dateOfBirth: optionalDateOfBirth,
  playingPosition: optionalPlayingPositionSchema,
  shirtNumber: optionalShirtNumberSchema,
});

export async function createPlayer(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const parsed = createPlayerSchema.safeParse({
      name: formData.get("name"),
      dateOfBirth: formData.get("dateOfBirth") ?? undefined,
      playingPosition: optionalFormEntry(formData.get("playingPosition")),
      shirtNumber: optionalFormEntry(formData.get("shirtNumber")),
    });

    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message };
    }

    const teamId = await getTeamId();

    await database.player.create({
      data: {
        name: parsed.data.name,
        teamId,
        dateOfBirth: parsed.data.dateOfBirth,
        playingPosition: parsed.data.playingPosition as PlayingPosition | null,
        shirtNumber: parsed.data.shirtNumber,
      },
    });

    revalidatePath("/players");
  } catch {
    return {
      success: false,
      error: "No se pudo crear el jugador. Inténtalo de nuevo.",
    };
  }

  redirect("/players");
}

const updatePlayerSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "El nombre es obligatorio").max(100),
  status: z.enum([
    "AVAILABLE",
    "MODIFIED_TRAINING",
    "INJURED",
    "ILL",
    "UNAVAILABLE",
  ]),
  dateOfBirth: z.union([z.undefined(), optionalDateOfBirth.nullable()]),
  playingPosition: z.union([
    z.undefined(),
    optionalPlayingPositionSchema.nullable(),
  ]),
  shirtNumber: z.union([z.undefined(), optionalShirtNumberSchema.nullable()]),
  reminderConsentAction: reminderConsentActionSchema.default("LEAVE"),
});

export async function updatePlayer(
  _prev: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  try {
    const parsed = updatePlayerSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      status: formData.get("status"),
      dateOfBirth: blankToNull(formData.get("dateOfBirth")),
      playingPosition: blankToNull(formData.get("playingPosition")),
      shirtNumber: blankToNull(formData.get("shirtNumber")),
      reminderConsentAction: formData.get("reminderConsentAction") || "LEAVE",
    });

    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message };
    }

    const { teamId, timeZone } = await getStaffTeamContext();

    let nextConsentState: PlayerReminderConsentState | undefined;
    const action = parsed.data.reminderConsentAction;
    if (action === "GRANT_ASSISTED") {
      nextConsentState = "ASSISTED_GUARDIAN_GRANTED";
    } else if (action === "REVOKE_SUPERVISION") {
      nextConsentState = "GUARDIAN_BLOCKED";
    } else if (action === "CLEAR_TO_ELIGIBLE") {
      nextConsentState = "ELIGIBLE";
    }

    await database.$transaction(async (tx) => {
      await tx.player.update({
        where: { id: parsed.data.id, teamId },
        data: {
          name: parsed.data.name,
          status: parsed.data.status as PlayerStatus,
          dateOfBirth: parsed.data.dateOfBirth,
          playingPosition: parsed.data.playingPosition as
            | PlayingPosition
            | null
            | undefined,
          shirtNumber: parsed.data.shirtNumber,
          ...(nextConsentState
            ? { reminderConsentState: nextConsentState }
            : {}),
        },
      });

      const hasActiveInjury = await playerHasActiveInjury(
        tx,
        parsed.data.id,
        toCivilDateString(new Date(), timeZone),
        timeZone
      );
      if (
        isPlayerStatusOverrideBlocked({
          hasActiveInjury,
          requestedStatus: parsed.data.status,
        })
      ) {
        throw new UserFacingError(
          "No se puede cambiar el estado mientras haya una lesión abierta. Cierra la lesión primero."
        );
      }

      if (action === "REVOKE_SUPERVISION") {
        await tx.pushSubscription.deleteMany({
          where: { playerId: parsed.data.id },
        });
      }
    });

    revalidatePath("/players");
    revalidatePath(`/players/${parsed.data.id}`);
  } catch (error) {
    return actionFailure(
      error,
      "updatePlayer",
      "No se pudo guardar el jugador. Inténtalo de nuevo."
    );
  }

  redirect("/players");
}

export async function archivePlayer(playerId: string): Promise<void> {
  const teamId = await getTeamId();

  await database.player.update({
    where: { id: playerId, teamId },
    data: { isArchived: true },
  });

  revalidatePath("/players");
  revalidatePath("/");
}

export async function updatePlayerPhoto(
  formData: FormData
): Promise<PhotoActionResult> {
  try {
    const playerId = formData.get("playerId");
    const file = formData.get("file");

    if (typeof playerId !== "string" || playerId.length === 0) {
      throw new UserFacingError("Jugador no válido.");
    }

    if (!(file instanceof File)) {
      throw new UserFacingError("Selecciona una imagen válida.");
    }

    const teamId = await getTeamId();
    const player = await database.player.findUnique({
      where: { id: playerId, teamId },
      select: {
        id: true,
        imageUrl: true,
        name: true,
      },
    });

    if (!player) {
      throw new UserFacingError("Jugador no encontrado.");
    }

    const imageUpload = await uploadImage({
      file,
      objectKey: buildObjectKey({
        target: "player",
        entityId: player.id,
        fileName: file.name || `${player.name}.webp`,
        teamId,
      }),
      previousUrl: player.imageUrl,
    });

    await database.player.update({
      where: { id: player.id, teamId },
      data: {
        imageUrl: imageUpload.url,
      },
    });

    revalidatePath("/players");
    revalidatePath(`/players/${player.id}`);
    revalidatePath("/wellness");

    return {
      success: true,
      imageUrl: imageUpload.url,
    };
  } catch (error) {
    return actionFailure(
      error,
      "updatePlayerPhoto",
      "No se pudo subir la foto del jugador."
    );
  }
}
