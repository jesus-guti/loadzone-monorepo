import { currentUser } from "@repo/auth/server";
import { database } from "@repo/database";
import { getPrivateImage } from "@repo/storage";
import { parseImageVariant } from "@repo/storage/shared";
import { type NextRequest, NextResponse } from "next/server";
import { getCurrentStaffContext } from "@/lib/auth-context";

const clubLogoPath = /^clubs\/([\w-]+)\/logo\/[\w.-]+$/;
const teamLogoPath = /^teams\/([\w-]+)\/logo\/[\w.-]+$/;
const playerPhotoPath = /^teams\/([\w-]+)\/players\/([\w-]+)\/[\w.-]+$/;
const clubProfilePath = /^clubs\/([\w-]+)\/users\/([\w-]+)\/profile\/[\w.-]+$/;
const userProfilePath = /^users\/([\w-]+)\/profile\/[\w.-]+$/;
const dotSegment = /\/(?:\.|\.\.)$/;

async function canReadImage(
  pathname: string,
  viewerId: string
): Promise<boolean> {
  if (dotSegment.test(pathname)) {
    return false;
  }

  const profile = clubProfilePath.exec(pathname);
  if (
    profile?.[2] === viewerId ||
    userProfilePath.exec(pathname)?.[1] === viewerId
  ) {
    return true;
  }

  const clubLogo = clubLogoPath.exec(pathname);
  const teamLogo = teamLogoPath.exec(pathname);
  const playerPhoto = playerPhotoPath.exec(pathname);
  if (!(clubLogo || profile || teamLogo || playerPhoto)) {
    return false;
  }

  const workspace = await getCurrentStaffContext();
  const clubId = workspace?.club?.id;
  if (!(workspace && clubId)) {
    return false;
  }
  if (clubLogo) {
    return clubLogo[1] === clubId;
  }
  if (profile) {
    const userId = profile[2];
    if (profile[1] !== clubId || !userId) {
      return false;
    }
    const membership = await database.membership.findUnique({
      where: { userId_clubId: { userId, clubId } },
      select: { id: true },
    });
    return membership !== null;
  }

  const teamId = (playerPhoto ?? teamLogo)?.[1];
  if (!(teamId && workspace.teams.some((team) => team.id === teamId))) {
    return false;
  }
  const playerId = playerPhoto?.[2];
  if (playerId) {
    const player = await database.player.findUnique({
      where: { id: playerId, teamId, team: { clubId } },
      select: { id: true },
    });
    return player !== null;
  }
  return true;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const authenticatedUser = await currentUser();
  if (!authenticatedUser) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const pathname = request.nextUrl.searchParams.get("pathname");
  if (!pathname) {
    return NextResponse.json(
      { error: "Ruta de blob no válida." },
      { status: 400 }
    );
  }

  if (!(await canReadImage(pathname, authenticatedUser.id))) {
    return new NextResponse("Not found", { status: 404 });
  }

  const result = await getPrivateImage(pathname, {
    variant: parseImageVariant(request.nextUrl.searchParams.get("variant")),
    ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
  });

  if (!result) {
    return new NextResponse("Not found", { status: 404 });
  }

  const cacheControl = "private, no-cache";

  if (result.status === 304) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        "Cache-Control": cacheControl,
        ETag: result.etag,
      },
    });
  }

  return new NextResponse(result.body, {
    headers: {
      "Cache-Control": cacheControl,
      "Content-Type": result.contentType,
      ETag: result.etag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
