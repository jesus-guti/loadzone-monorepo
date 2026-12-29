import "server-only";

import { z } from "zod";

export type Vapid = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

export function base64UrlKey(length: number) {
  return z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${length}}$`));
}

const vapidEnvSchema = z.object({
  VAPID_PUBLIC_KEY: base64UrlKey(87),
  VAPID_PRIVATE_KEY: base64UrlKey(43),
  VAPID_SUBJECT: z.email(),
});

export function readVapid(): Vapid | null {
  const env = {
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
  };
  if (Object.values(env).every((value) => value === undefined)) {
    return null;
  }

  const parsed = vapidEnvSchema.safeParse(env);
  if (!parsed.success) {
    const names = [
      ...new Set(parsed.error.issues.map((issue) => String(issue.path[0]))),
    ];
    console.error(`Push is disabled: missing or malformed ${names.join(", ")}`);
    return null;
  }

  return {
    publicKey: parsed.data.VAPID_PUBLIC_KEY,
    privateKey: parsed.data.VAPID_PRIVATE_KEY,
    subject: `mailto:${parsed.data.VAPID_SUBJECT}`,
  };
}
