import { database } from "@repo/database";
import {
  type GoogleIdentity,
  linkPlayerGoogle,
} from "@repo/database/player-google";
import { Button } from "@repo/design-system/components/button";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getGoogleIdentity,
  playerAuthOptions,
  signedInPlayerToken,
} from "@/lib/player-auth";
import { PLAYER_TOKEN_COOKIE } from "@/lib/player-cookies";
import { GoogleSignInButton } from "../components/google-access-button";

export const dynamic = "force-dynamic";

type ConnectPageProperties = {
  readonly searchParams: Promise<{ error?: string }>;
};

async function getInvitedPlayer() {
  const token = (await cookies()).get(PLAYER_TOKEN_COOKIE)?.value;
  return token
    ? await database.player.findUnique({
        where: { token, isArchived: false },
        select: {
          id: true,
          name: true,
          token: true,
          userId: true,
          googleIdentity: { select: { playerId: true } },
          team: { select: { name: true, clubId: true } },
        },
      })
    : null;
}

type InvitedPlayer = NonNullable<Awaited<ReturnType<typeof getInvitedPlayer>>>;

function ConfirmLink({
  identity,
  player,
}: {
  readonly identity: GoogleIdentity;
  readonly player: InvitedPlayer;
}) {
  async function confirm() {
    "use server";

    const current = await getGoogleIdentity();
    const linked =
      current?.subject === identity.subject &&
      (await linkPlayerGoogle(database, current, {
        playerId: player.id,
        clubId: player.team.clubId,
        token: player.token,
      }));
    redirect(linked ? "/" : "/connect?error=link");
  }

  return (
    <>
      <div className="rounded-2xl bg-bg-secondary px-4 py-3">
        <p className="font-semibold text-text-primary">{player.name}</p>
        <p className="text-sm text-text-secondary">{player.team.name}</p>
      </div>
      <p className="break-words text-text-secondary">
        Vas a entrar en esta ficha con <strong>{identity.email}</strong>.
      </p>
      <form action={confirm}>
        <Button
          className="h-12 min-h-12 w-full rounded-full font-semibold text-sm"
          type="submit"
        >
          Sí, soy yo
        </Button>
      </form>
    </>
  );
}

function getStatus(
  identity: GoogleIdentity | null,
  player: InvitedPlayer | null,
  linkedToken: string | null
) {
  if (!identity) {
    return null;
  }
  if (linkedToken) {
    return "ya abre otra ficha. Para esta, usa otra cuenta de Google o sigue entrando con tu enlace personal.";
  }
  if (player?.userId || player?.googleIdentity) {
    return "no es la cuenta vinculada a esta ficha. Entra con la que vinculaste o con tu enlace personal.";
  }
  return player
    ? null
    : "no tiene ninguna ficha activa vinculada. Abre el enlace personal de tu cuerpo técnico para vincularla.";
}

export default async function ConnectPage({
  searchParams,
}: ConnectPageProperties) {
  if (!playerAuthOptions) {
    notFound();
  }

  const [{ error }, identity, player, linkedToken] = await Promise.all([
    searchParams,
    getGoogleIdentity(),
    getInvitedPlayer(),
    signedInPlayerToken(),
  ]);
  if (linkedToken && (!player || player.token === linkedToken)) {
    redirect("/");
  }

  const status = getStatus(identity, player, linkedToken);
  const backHref = linkedToken && player ? `/${player.token}` : "/";
  const confirmation =
    identity && player && !status ? (
      <ConfirmLink identity={identity} player={player} />
    ) : null;

  return (
    <div className="flex min-h-dvh flex-col justify-center gap-5 px-6">
      <h1 className="font-bold text-2xl">
        {confirmation ? "¿Eres tú?" : "Entrar con Google"}
      </h1>
      {error ? (
        <p className="text-text-secondary" role="alert">
          {error === "link"
            ? "No se pudo vincular la cuenta con esta ficha."
            : "No se completó el acceso con Google. Puedes intentarlo de nuevo."}
        </p>
      ) : null}
      {confirmation}
      {status ? (
        <p className="break-words text-text-secondary">
          <strong>{identity?.email}</strong> {status}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <GoogleSignInButton
          label={identity ? "Usar otra cuenta" : "Continuar con Google"}
          variant={confirmation ? "outline" : "default"}
        />
        <Button
          className="h-12 min-h-12 rounded-full px-4 font-semibold text-sm"
          render={<Link href={backHref}>Volver</Link>}
          variant="ghost"
        />
      </div>
    </div>
  );
}
