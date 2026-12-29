"use client";

import { PLAYER_TOKEN_COOKIE } from "@/lib/player-cookies";

const STORAGE_KEY = "loadzone:player-token";

function readCookie(): string | null {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${PLAYER_TOKEN_COOKIE}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
}

function writeToken(token: string | null): void {
  if (typeof window === "undefined") {
    return;
  }
  const maxAge = token === null ? 0 : 60 * 60 * 24 * 365;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API is not available in all supported browsers (older iOS Safari)
  document.cookie = `${PLAYER_TOKEN_COOKIE}=${encodeURIComponent(token ?? "")}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  try {
    if (token === null) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, token);
    }
  } catch {
    if (readCookie() !== token) {
      console.warn("The player link could not be persisted in this browser.");
    }
  }
}

export function savePlayerToken(token: string): void {
  writeToken(token);
}

export function getPlayerToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return localStorage.getItem(STORAGE_KEY) || readCookie();
  } catch {
    return readCookie();
  }
}

export function clearPlayerToken(): void {
  writeToken(null);
}
