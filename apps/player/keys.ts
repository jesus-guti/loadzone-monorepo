import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const keys = () =>
  createEnv({
    emptyStringAsUndefined: true,
    server: {
      AUTH_GOOGLE_ID: z.string().min(1).optional(),
      AUTH_GOOGLE_SECRET: z.string().min(1).optional(),
      NEXTAUTH_URL: z.url().optional(),
      PLAYER_AUTH_SECRET: z.string().min(1).optional(),
      PWA_ICON_PATH_SECRET: z.string().min(1).optional(),
    },
    client: {
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
    },
    runtimeEnv: {
      AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
      AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
      NEXTAUTH_URL: process.env.NEXTAUTH_URL,
      PLAYER_AUTH_SECRET: process.env.PLAYER_AUTH_SECRET,
      PWA_ICON_PATH_SECRET: process.env.PWA_ICON_PATH_SECRET,
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    },
  });
