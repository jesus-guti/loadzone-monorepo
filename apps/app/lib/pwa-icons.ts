import {
  type PwaIconUrls,
  resolvePwaIconUrls,
} from "@repo/storage/pwa-icon-paths";
import { env } from "@/env";
import { getCurrentStaffContext } from "@/lib/auth-context";

/**
 * Home-screen icons for the staff app: active team logo, then its club logo,
 * then the LoadZone «LZ» icons. Unauthenticated visitors get LoadZone.
 */
export async function resolveCurrentStaffPwaIcons(): Promise<PwaIconUrls> {
  const staffContext = await getCurrentStaffContext().catch(() => null);

  return resolvePwaIconUrls({
    team: staffContext?.activeTeam ?? null,
    club: staffContext?.club ?? null,
    secret: env.PWA_ICON_PATH_SECRET,
    publicBaseUrl: env.PWA_BLOB_PUBLIC_BASE_URL,
  }).urls;
}
