import { database } from "@repo/database";
import { pwaIconLinks } from "@repo/storage/pwa-icon-paths";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { signedInPlayerToken } from "@/lib/player-auth";
import { LINK_SEARCH_HEADER } from "@/lib/player-link";
import { loadPlayerPwaIcons } from "@/lib/pwa-icons";
import { InstallPromptLazy } from "../components/install-prompt-lazy";
import { TokenPersistence } from "./components/token-persistence";
import { isPrototypeLabToken } from "./prototype-dd-05/constants";

type TokenLayoutProperties = {
  readonly children: ReactNode;
  readonly params: Promise<{ token: string }>;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;

  const icons = await loadPlayerPwaIcons(
    isPrototypeLabToken(token) ? null : token
  );

  return {
    manifest: `/manifest.json?token=${encodeURIComponent(token)}`,
    icons: pwaIconLinks(icons),
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "LoadZone",
      startupImage: [],
    },
  };
}

const TokenLayout = async ({ children, params }: TokenLayoutProperties) => {
  const { token } = await params;

  // PROTOTYPE lab token skips DB so reviewers can open the throwaway UI without seed data.
  if (isPrototypeLabToken(token)) {
    return <>{children}</>;
  }

  const player = await database.player.findUnique({
    where: { token, isArchived: false },
    select: { id: true },
  });

  if (!player) {
    notFound();
  }

  if ((await signedInPlayerToken()) === token) {
    redirect(`/${(await headers()).get(LINK_SEARCH_HEADER) ?? ""}`);
  }

  return (
    <>
      <TokenPersistence token={token} />
      {children}
      <InstallPromptLazy />
    </>
  );
};

export default TokenLayout;
