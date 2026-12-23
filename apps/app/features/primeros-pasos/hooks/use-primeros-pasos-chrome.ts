"use client";

import { useIsHydrated } from "@repo/design-system/hooks/use-mobile";
import { useCallback, useState } from "react";
import type { RecommendedSetupPanelChrome } from "@/lib/recommended-setup";
import {
  primerosPasosChromeKey,
  readPrimerosPasosChrome,
  writePrimerosPasosChrome,
} from "../lib/chrome-storage";

type UsePrimerosPasosChromeResult = {
  chrome: RecommendedSetupPanelChrome;
  setChrome: (next: RecommendedSetupPanelChrome) => void;
  hydrated: boolean;
};

/**
 * User×Club Primeros pasos chrome from localStorage.
 * Missing key ⇒ expanded. Server snapshot is always expanded until hydrate.
 */
export function usePrimerosPasosChrome(
  userId: string,
  clubId: string
): UsePrimerosPasosChromeResult {
  const hydrated = useIsHydrated();
  const key = primerosPasosChromeKey(userId, clubId);
  const [edit, setEdit] = useState<{
    key: string;
    value: RecommendedSetupPanelChrome;
  }>();
  const stored = hydrated
    ? readPrimerosPasosChrome(userId, clubId)
    : "expanded";
  const chrome = edit?.key === key ? edit.value : stored;

  const setChrome = useCallback(
    (next: RecommendedSetupPanelChrome): void => {
      setEdit({ key, value: next });
      writePrimerosPasosChrome(userId, clubId, next);
    },
    [key, userId, clubId]
  );

  return { chrome, setChrome, hydrated };
}
