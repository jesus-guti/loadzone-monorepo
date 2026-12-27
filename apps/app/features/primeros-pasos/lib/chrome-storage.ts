import type { RecommendedSetupPanelChrome } from "@/lib/recommended-setup";

export const PRIMEROS_PASOS_CHROME_KEY_PREFIX =
  "loadzone.primerosPasos.chrome.v1" as const;

export function primerosPasosChromeKey(userId: string, clubId: string): string {
  return `${PRIMEROS_PASOS_CHROME_KEY_PREFIX}:${userId}:${clubId}`;
}

export function parsePrimerosPasosChrome(
  raw: string | null
): RecommendedSetupPanelChrome {
  if (raw === "expanded" || raw === "minimized" || raw === "dismissed") {
    return raw;
  }
  return "expanded";
}

export function readPrimerosPasosChrome(
  userId: string,
  clubId: string
): RecommendedSetupPanelChrome {
  if (typeof window === "undefined") {
    return "expanded";
  }
  try {
    return parsePrimerosPasosChrome(
      window.localStorage.getItem(primerosPasosChromeKey(userId, clubId))
    );
  } catch {
    return "expanded";
  }
}

export function writePrimerosPasosChrome(
  userId: string,
  clubId: string,
  chrome: RecommendedSetupPanelChrome
): boolean {
  try {
    window.localStorage.setItem(primerosPasosChromeKey(userId, clubId), chrome);
    return true;
  } catch {
    return false;
  }
}
