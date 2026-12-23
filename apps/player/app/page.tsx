"use client";

import { Spinner } from "@repo/design-system/components/spinner";
import { useIsHydrated } from "@repo/design-system/hooks/use-mobile";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getPlayerToken } from "./lib/token-storage";

export default function RootPage() {
  const router = useRouter();
  const hydrated = useIsHydrated();
  const token = hydrated ? getPlayerToken() : null;

  useEffect(() => {
    if (token) {
      router.replace(`/${token}`);
    }
  }, [router, token]);

  if (!hydrated || token) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <h1 className="font-bold text-2xl">Enlace no válido</h1>
      <p className="mt-2 text-muted-foreground">
        Abre LoadZone desde el enlace personal que te ha compartido tu cuerpo
        técnico. Si ya lo usaste, puedes añadirlo a la pantalla de inicio para
        abrirlo como una app.
      </p>
    </div>
  );
}
