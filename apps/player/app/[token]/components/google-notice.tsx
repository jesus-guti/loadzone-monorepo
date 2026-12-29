import { database } from "@repo/database";
import { Button } from "@repo/design-system/components/button";
import { cookies } from "next/headers";
import { GoogleSignInButton } from "../../components/google-access-button";

const SNOOZE_COOKIE = "lz_google_notice_snoozed";
const SNOOZE_SECONDS = 60 * 60 * 24 * 14;

export async function GoogleNotice({
  playerId,
}: {
  readonly playerId: string;
}) {
  if ((await cookies()).get(SNOOZE_COOKIE)?.value === playerId) {
    return null;
  }
  const canLink = await database.player.findFirst({
    where: { id: playerId, userId: null, googleIdentity: { is: null } },
    select: { id: true },
  });
  if (!canLink) {
    return null;
  }

  async function snooze() {
    "use server";

    (await cookies()).set(SNOOZE_COOKIE, playerId, {
      httpOnly: true,
      maxAge: SNOOZE_SECONDS,
      sameSite: "lax",
    });
  }

  return (
    <aside
      aria-labelledby="google-notice-title"
      className="space-y-3 rounded-2xl bg-bg-secondary px-4 py-4"
    >
      <div className="space-y-1">
        <h2
          className="font-semibold text-sm text-text-primary"
          id="google-notice-title"
        >
          Ahora puedes entrar con Google
        </h2>
        <p className="text-sm text-text-secondary">
          Vincula tu cuenta una vez y no tendrás que buscar tu enlace. El enlace
          seguirá funcionando igual.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <GoogleSignInButton label="Vincular con Google" variant="outline" />
        <form action={snooze}>
          <Button
            className="h-12 min-h-12 rounded-full px-4 font-semibold text-sm"
            type="submit"
            variant="ghost"
          >
            Ahora no
          </Button>
        </form>
      </div>
    </aside>
  );
}
