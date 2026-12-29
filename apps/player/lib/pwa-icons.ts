import { database } from "@repo/database";
import {
  type PwaIconUrls,
  resolvePwaIconUrls,
} from "@repo/storage/pwa-icon-paths";
import type { Metadata } from "next";
import { keys } from "@/keys";

const orgLogo = { id: true, logoUrl: true } as const;

export async function loadPlayerPwaIcons(
  token: string | null
): Promise<PwaIconUrls> {
  const player = token
    ? await database.player.findUnique({
        where: { token, isArchived: false },
        select: { team: { select: { ...orgLogo, club: { select: orgLogo } } } },
      })
    : null;

  return resolvePwaIconUrls({
    team: player?.team ?? null,
    club: player?.team.club ?? null,
    secret: keys().PWA_ICON_PATH_SECRET,
  }).urls;
}

export function playerIconMetadata(icons: PwaIconUrls): Metadata["icons"] {
  return {
    icon: [{ url: icons.icon192, sizes: "192x192", type: "image/png" }],
    apple: [{ url: icons.appleTouch, sizes: "180x180", type: "image/png" }],
  };
}
