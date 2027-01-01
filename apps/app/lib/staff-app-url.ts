import { env } from "@/env";

const TRAILING_SLASH_PATTERN = /\/$/;

export function staffAppUrl(path: string): string {
  const base = env.NEXT_PUBLIC_APP_URL.replace(TRAILING_SLASH_PATTERN, "");
  return `${base}${path}`;
}

export function staffInviteAcceptUrl(rawToken: string): string {
  return staffAppUrl(`/invite/${rawToken}`);
}

export function staffPasswordResetUrl(rawToken: string): string {
  return staffAppUrl(`/reset-password/${rawToken}`);
}
