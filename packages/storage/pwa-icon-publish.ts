import "server-only";

import { keys } from "./keys";
import { generateOrgPwaIcons } from "./pwa-icon-generate";
import {
  PWA_ICON_FILENAMES,
  type PwaIconFilename,
  type PwaIconKind,
  pwaIconObjectPath,
  pwaIconOpaqueHash,
} from "./pwa-icon-paths";
import { deletePublicPwaIcon, uploadPublicPwaIcon } from "./pwa-public";

type OrgLogo = {
  readonly kind: PwaIconKind;
  readonly entityId: string;
  readonly logoUrl: string;
};

function iconObjectPath(
  { kind, entityId, logoUrl }: OrgLogo,
  filename: PwaIconFilename
): string {
  const secret = keys().PWA_ICON_PATH_SECRET;
  if (!secret) {
    throw new Error("PWA_ICON_PATH_SECRET no está configurado.");
  }
  return pwaIconObjectPath(
    kind,
    pwaIconOpaqueHash(kind, entityId, logoUrl, secret),
    filename
  );
}

export function orgPwaIconsEnabled(): boolean {
  const { PWA_BLOB_PUBLIC_BASE_URL, PWA_ICON_PATH_SECRET } = keys();
  return Boolean(PWA_BLOB_PUBLIC_BASE_URL && PWA_ICON_PATH_SECRET);
}

export async function publishOrgPwaIcons(
  logo: OrgLogo,
  logoBytes: Buffer
): Promise<void> {
  const icons = await generateOrgPwaIcons(logoBytes);

  for (const icon of icons) {
    await uploadPublicPwaIcon({
      pathname: iconObjectPath(logo, icon.filename),
      body: icon.body,
    });
  }
}

export async function deleteOrgPwaIcons(logo: OrgLogo): Promise<void> {
  const failures: unknown[] = [];
  for (const filename of PWA_ICON_FILENAMES) {
    try {
      await deletePublicPwaIcon(iconObjectPath(logo, filename));
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(
      failures,
      "Some public PWA icons could not be deleted"
    );
  }
}
