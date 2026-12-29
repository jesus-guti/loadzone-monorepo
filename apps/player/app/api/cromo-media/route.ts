import { database } from "@repo/database";
import { getPrivateImage, privateImageCacheControl } from "@repo/storage";
import { toBlobDeleteTarget } from "@repo/storage/shared";
import { cromoMediaVersion } from "@repo/streak-cromo/model";
import { type NextRequest, NextResponse } from "next/server";
import { signedInPlayerToken } from "@/lib/player-auth";
import { PLAYER_TOKEN_COOKIE } from "@/lib/player-cookies";

type CromoMediaKind = "photo" | "crest";

function parseKind(raw: string | null): CromoMediaKind | null {
  if (raw === "photo" || raw === "crest") {
    return raw;
  }
  return null;
}

/**
 * Cookie-authed private blob proxy for Streak Cromo identity chrome.
 * Serves only this Player's photo or their Club crest — never Team logo.
 * Auth via the Google session (`session=1`) or `lz_player_token`; never accept or log the token from the query string.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const kind = parseKind(request.nextUrl.searchParams.get("kind"));
  if (!kind) {
    return NextResponse.json(
      { error: "Solicitud no válida." },
      { status: 400 }
    );
  }

  const token = request.nextUrl.searchParams.has("session")
    ? await signedInPlayerToken()
    : request.cookies.get(PLAYER_TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const player = await database.player.findUnique({
    where: { token, isArchived: false },
    select: {
      imageUrl: true,
      team: {
        select: {
          club: {
            select: { logoUrl: true },
          },
        },
      },
    },
  });

  if (!player) {
    return new NextResponse("Not found", { status: 404 });
  }

  const stored = kind === "photo" ? player.imageUrl : player.team.club.logoUrl;

  if (!stored) {
    return new NextResponse("Not found", { status: 404 });
  }

  // Full-quality original: the cromo is the one place the photo is shown big.
  const result = await getPrivateImage(toBlobDeleteTarget(stored), {
    ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
  });

  if (!result) {
    return new NextResponse("Not found", { status: 404 });
  }

  // A stale `v` still gets today's image, but must not be cached under that URL.
  const cacheControl = privateImageCacheControl(
    request.nextUrl.searchParams.get("v") === cromoMediaVersion(stored)
  );

  if (result.status === 304) {
    return new NextResponse(null, {
      status: 304,
      headers: { "Cache-Control": cacheControl, ETag: result.etag },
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
