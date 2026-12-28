import "server-only";

import { getPrivateImage } from "./index";
import { keys } from "./keys";
import {
  generatePwaIcon,
  PWA_ICONS,
  type PwaIconFilename,
} from "./pwa-icon-generate";
import {
  type OrgLogoRef,
  type PwaIconKind,
  pwaIconOpaqueHash,
} from "./pwa-icon-paths";
import { toBlobDeleteTarget } from "./shared";

const ONE_DAY_SECONDS = 60 * 60 * 24;

export type PwaIconParams = {
  readonly kind: string;
  readonly hash: string;
  readonly filename: string;
};

function isPwaIconKind(value: string): value is PwaIconKind {
  return value === "club" || value === "team";
}

function isPwaIconFilename(value: string): value is PwaIconFilename {
  return Object.hasOwn(PWA_ICONS, value);
}

export async function pwaIconResponse(
  { kind, hash, filename }: PwaIconParams,
  findOrgs: Record<PwaIconKind, () => Promise<readonly OrgLogoRef[]>>
): Promise<Response> {
  const notFound = new Response("Not found", { status: 404 });
  const secret = keys().PWA_ICON_PATH_SECRET;
  if (!(secret && isPwaIconKind(kind) && isPwaIconFilename(filename))) {
    return notFound;
  }

  const orgs = await findOrgs[kind]();
  const logoUrl = orgs.find(
    (org) =>
      org.logoUrl &&
      pwaIconOpaqueHash(kind, org.id, org.logoUrl, secret) === hash
  )?.logoUrl;
  if (!logoUrl) {
    return notFound;
  }

  const logo = await getPrivateImage(toBlobDeleteTarget(logoUrl));
  if (logo?.status !== 200) {
    return notFound;
  }

  const logoBytes = Buffer.from(await new Response(logo.body).arrayBuffer());
  const icon = await generatePwaIcon(logoBytes, filename);
  return new Response(new Uint8Array(icon), {
    headers: {
      "Cache-Control": `public, max-age=${ONE_DAY_SECONDS}, s-maxage=${ONE_DAY_SECONDS}`,
      "Content-Type": "image/png",
    },
  });
}
