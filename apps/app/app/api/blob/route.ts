import { currentUser } from "@repo/auth/server";
import { getPrivateImage, privateImageCacheControl } from "@repo/storage";
import {
  isPrivateImagePathname,
  parseImageVariant,
} from "@repo/storage/shared";
import { type NextRequest, NextResponse } from "next/server";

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

  if (!isPrivateImagePathname(pathname)) {
    return NextResponse.json(
      { error: "Ruta de blob no válida." },
      { status: 400 }
    );
  }

  const result = await getPrivateImage(pathname, {
    variant: parseImageVariant(request.nextUrl.searchParams.get("variant")),
    ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
  });

  if (!result) {
    return new NextResponse("Not found", { status: 404 });
  }

  const cacheControl = privateImageCacheControl(!result.degraded);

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
