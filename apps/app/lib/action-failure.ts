import { UserFacingError } from "@repo/user-facing-error";

export function actionFailure(
  error: unknown,
  action: string,
  fallback: string
) {
  if (error instanceof UserFacingError) {
    return { success: false, error: error.message };
  }

  console.error(action, error);
  return { success: false, error: fallback };
}
