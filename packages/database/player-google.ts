import type { PrismaClient } from "./generated/client";

export type GoogleIdentity = { subject: string; email: string };

export function linkPlayerGoogle(
  db: PrismaClient,
  identity: GoogleIdentity,
  invitation: { playerId: string; clubId: string; token: string }
): Promise<boolean> {
  const { playerId, clubId, token } = invitation;
  const { subject, email } = identity;

  return db.$transaction(
    async (tx) => {
      const players = await tx.$queryRaw<{ id: string }[]>`
        SELECT p."id"
        FROM "Player" p
        JOIN "Team" t ON t."id" = p."teamId"
        WHERE p."id" = ${playerId} AND p."token" = ${token}
          AND t."clubId" = ${clubId} AND NOT p."isArchived"
          AND p."userId" IS NULL
        FOR NO KEY UPDATE OF p FOR SHARE OF t
      `;
      if (players.length === 0) {
        return false;
      }

      const [staff] = await tx.$queryRaw<{ exists: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM "User" WHERE lower(btrim("email")) = ${email.trim().toLowerCase()}
        ) OR EXISTS (
          SELECT 1 FROM "Account"
          WHERE "provider" = 'google' AND "providerAccountId" = ${subject}
        ) AS "exists"
      `;
      if (staff?.exists) {
        return false;
      }

      const data = { playerId, subject, clubId };
      const { count } = await tx.playerGoogleIdentity.createMany({
        data,
        skipDuplicates: true,
      });
      if (count === 1) {
        return true;
      }

      const existing = await tx.playerGoogleIdentity.findUnique({
        where: data,
      });
      return existing !== null;
    },
    { isolationLevel: "ReadCommitted" }
  );
}

export async function googlePlayerToken(
  db: PrismaClient,
  subject: string
): Promise<string | null> {
  const [player] = await db.$queryRaw<{ token: string }[]>`
    SELECT p."token"
    FROM "PlayerGoogleIdentity" g
    JOIN "Player" p ON p."id" = g."playerId"
    JOIN "Team" t ON t."id" = p."teamId" AND t."clubId" = g."clubId"
    WHERE g."subject" = ${subject} AND NOT p."isArchived" AND p."userId" IS NULL
  `;

  return player?.token ?? null;
}
