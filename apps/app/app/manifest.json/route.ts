import type { MetadataRoute } from "next";
import { NextResponse } from "next/server";
import { resolveCurrentStaffPwaIcons } from "@/lib/pwa-icons";

export async function GET(): Promise<Response> {
  const icons = await resolveCurrentStaffPwaIcons();

  const manifest: MetadataRoute.Manifest = {
    name: "LoadZone",
    short_name: "LoadZone",
    description: "Gestión de carga y bienestar deportivo",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      {
        src: icons.icon192,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: icons.icon512,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: icons.icon512Maskable,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
