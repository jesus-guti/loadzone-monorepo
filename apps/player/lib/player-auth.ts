import { database } from "@repo/database";
import {
  type GoogleIdentity,
  googlePlayerToken,
} from "@repo/database/player-google";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import type { NextAuthOptions } from "next-auth";
import { getToken } from "next-auth/jwt";
import GoogleProvider from "next-auth/providers/google";
import { cache } from "react";
import { z } from "zod";
import { keys } from "@/keys";

const PLAYER_SESSION_COOKIE = "lz_player_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

const verifiedProfile = z.object({ email_verified: z.literal(true) });

const googleSession = z.object({ sub: z.string().min(1), email: z.email() });

function createPlayerAuthOptions(): NextAuthOptions | null {
  const {
    AUTH_GOOGLE_ID,
    AUTH_GOOGLE_SECRET,
    NEXTAUTH_URL,
    PLAYER_AUTH_SECRET,
  } = keys();
  if (
    !(
      AUTH_GOOGLE_ID &&
      AUTH_GOOGLE_SECRET &&
      NEXTAUTH_URL &&
      PLAYER_AUTH_SECRET
    )
  ) {
    return null;
  }

  return {
    secret: PLAYER_AUTH_SECRET,
    providers: [
      GoogleProvider({
        clientId: AUTH_GOOGLE_ID,
        clientSecret: AUTH_GOOGLE_SECRET,
        authorization: { params: { prompt: "select_account" } },
      }),
    ],
    session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
    jwt: { maxAge: SESSION_MAX_AGE_SECONDS },
    cookies: {
      sessionToken: {
        name: PLAYER_SESSION_COOKIE,
        options: {
          httpOnly: true,
          path: "/",
          sameSite: "lax",
          secure: NEXTAUTH_URL.startsWith("https://"),
        },
      },
    },
    pages: { signIn: "/connect", error: "/connect" },
    callbacks: {
      signIn: ({ profile }) => verifiedProfile.safeParse(profile).success,
    },
  };
}

export const playerAuthOptions = createPlayerAuthOptions();

export const getGoogleIdentity = cache(
  async (): Promise<GoogleIdentity | null> => {
    if (!playerAuthOptions) {
      return null;
    }
    const session = googleSession.safeParse(
      await getToken({
        cookieName: PLAYER_SESSION_COOKIE,
        req: new NextRequest("http://player", { headers: await headers() }),
        secret: playerAuthOptions.secret,
      })
    );
    return session.success
      ? { subject: session.data.sub, email: session.data.email }
      : null;
  }
);

export const signedInPlayerToken = cache(async (): Promise<string | null> => {
  const identity = await getGoogleIdentity();
  return identity ? googlePlayerToken(database, identity.subject) : null;
});
