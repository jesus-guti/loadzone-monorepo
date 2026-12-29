"use client";

import { Spinner } from "@repo/design-system/components/spinner";
import { useIsHydrated } from "@repo/design-system/hooks/use-mobile";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { getPlayerToken } from "../lib/token-storage";

export function SavedLink({ children }: { readonly children: ReactNode }) {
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

  return children;
}
