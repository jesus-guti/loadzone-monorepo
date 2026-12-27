"use server";

import { currentUser } from "@repo/auth/server";
import { database } from "@repo/database";
import { buildObjectKey, uploadImage } from "@repo/storage";
import { UserFacingError } from "@repo/user-facing-error";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionFailure } from "@/lib/action-failure";

type ProfileActionResult = {
  success: boolean;
  error?: string;
  image?: string | null;
  name?: string | null;
};

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(100),
});

export async function updateCurrentUserProfile(
  formData: FormData
): Promise<ProfileActionResult> {
  try {
    const authenticatedUser = await currentUser();
    if (!authenticatedUser) {
      throw new UserFacingError("No autorizado.");
    }

    const parsed = profileSchema.safeParse({
      name: formData.get("name"),
    });

    if (!parsed.success) {
      throw new UserFacingError(
        parsed.error.issues[0]?.message ?? "Datos no válidos."
      );
    }

    const file = formData.get("file");
    const clubId = authenticatedUser.memberships[0]?.clubId;

    const currentDatabaseUser = await database.user.findUnique({
      where: { id: authenticatedUser.id },
      select: {
        id: true,
        image: true,
      },
    });

    if (!currentDatabaseUser) {
      throw new UserFacingError("Usuario no encontrado.");
    }

    let nextImage = currentDatabaseUser.image;

    if (file instanceof File && file.size > 0) {
      const imageUpload = await uploadImage({
        file,
        objectKey: buildObjectKey({
          target: "user",
          clubId,
          entityId: authenticatedUser.id,
          fileName: file.name || `${parsed.data.name}.webp`,
        }),
        previousUrl: currentDatabaseUser.image,
      });

      nextImage = imageUpload.url;
    }

    const updatedUser = await database.user.update({
      where: { id: authenticatedUser.id },
      data: {
        image: nextImage,
        name: parsed.data.name,
      },
      select: {
        image: true,
        name: true,
      },
    });

    revalidatePath("/");
    revalidatePath("/settings/cuenta");
    revalidatePath("/settings");

    return {
      success: true,
      image: updatedUser.image,
      name: updatedUser.name,
    };
  } catch (error) {
    return actionFailure(
      error,
      "updateCurrentUserProfile",
      "No se pudo actualizar el perfil."
    );
  }
}
