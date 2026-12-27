"use server";

import { hashPassword, verifyPassword } from "@repo/auth/server";
import { database } from "@repo/database";
import {
  changePassword,
  completePasswordReset,
  peekPasswordReset,
  requestPasswordReset,
  StaffIdentityError,
} from "@repo/database/staff-identity";
import { env } from "@/env";
import { getCurrentUserState } from "@/lib/auth-context";

const TRAILING_SLASH_PATTERN = /\/$/;

export type StaffPasswordActionResult = {
  success: boolean;
  error?: string;
};

const clock = { now: () => new Date() };

function resetUrlForToken(rawToken: string): string {
  const base = env.NEXT_PUBLIC_APP_URL.replace(TRAILING_SLASH_PATTERN, "");
  return `${base}/reset-password/${rawToken}`;
}

function asActionError(error: unknown): StaffPasswordActionResult {
  if (error instanceof StaffIdentityError) {
    return { success: false, error: error.message };
  }
  console.error("[password-reset]");
  return { success: false, error: "No se pudo completar la acción." };
}

export async function requestStaffPasswordReset(
  email: string
): Promise<StaffPasswordActionResult> {
  try {
    await requestPasswordReset(database, clock, {
      email,
      resetUrlForToken,
    });
    return { success: true };
  } catch (error) {
    return asActionError(error);
  }
}

export async function loadPasswordResetPreview(rawToken: string) {
  return peekPasswordReset(database, clock, rawToken);
}

export async function completeStaffPasswordReset(input: {
  rawToken: string;
  password: string;
}): Promise<StaffPasswordActionResult> {
  try {
    await completePasswordReset(database, clock, {
      rawToken: input.rawToken,
      password: input.password,
      hashPassword,
    });
    return { success: true };
  } catch (error) {
    return asActionError(error);
  }
}

export async function changeStaffPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<StaffPasswordActionResult> {
  const user = await getCurrentUserState();
  if (!user) {
    return { success: false, error: "Debes iniciar sesión." };
  }
  try {
    await changePassword(database, {
      userId: user.id,
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
      verifyPassword,
      hashPassword,
    });
    return { success: true };
  } catch (error) {
    return asActionError(error);
  }
}
