import { database } from "@repo/database";
import {
  type PwaIconParams,
  pwaIconResponse,
} from "@repo/storage/pwa-icon-response";

const withLogo = {
  where: { logoUrl: { not: null } },
  select: { id: true, logoUrl: true },
} as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<PwaIconParams> }
): Promise<Response> {
  return pwaIconResponse(await params, {
    club: () => database.club.findMany(withLogo),
    team: () => database.team.findMany(withLogo),
  });
}
