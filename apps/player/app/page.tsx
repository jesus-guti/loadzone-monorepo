import { pwaIconLinks } from "@repo/storage/pwa-icon-paths";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { playerAuthOptions, signedInPlayerToken } from "@/lib/player-auth";
import { PLAYER_TOKEN_COOKIE } from "@/lib/player-cookies";
import { loadPlayerPwaIcons } from "@/lib/pwa-icons";
import PlayerPage from "./[token]/page";
import { GoogleSignInButton } from "./components/google-access-button";
import { InstallPromptLazy } from "./components/install-prompt-lazy";
import { SavedLink } from "./components/saved-link";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const token = await signedInPlayerToken();
  return token
    ? {
        manifest: null,
        icons: pwaIconLinks(await loadPlayerPwaIcons(token)),
      }
    : {};
}

type RootPageProperties = {
  readonly searchParams: Promise<{ date?: string }>;
};

export default async function RootPage({ searchParams }: RootPageProperties) {
  const token = await signedInPlayerToken();

  if (token) {
    return (
      <>
        <link
          crossOrigin="use-credentials"
          href="/manifest.json"
          rel="manifest"
        />
        <PlayerPage
          params={Promise.resolve({ token })}
          searchParams={searchParams}
        />
        <InstallPromptLazy />
      </>
    );
  }

  const savedLink = (await cookies()).get(PLAYER_TOKEN_COOKIE)?.value;
  if (savedLink) {
    redirect(`/${encodeURIComponent(savedLink)}`);
  }

  return (
    <SavedLink>
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
        <div>
          <h1 className="font-bold text-2xl">
            {playerAuthOptions ? "Entra en LoadZone" : "Enlace no válido"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            Abre LoadZone desde el enlace personal que te ha compartido tu
            cuerpo técnico. Si ya lo usaste, puedes añadirlo a la pantalla de
            inicio para abrirlo como una app.
          </p>
        </div>
        {playerAuthOptions ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              ¿Ya vinculaste tu cuenta?
            </p>
            <GoogleSignInButton label="Entrar con Google" />
          </div>
        ) : null}
      </div>
    </SavedLink>
  );
}
