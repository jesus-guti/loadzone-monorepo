DO $$
BEGIN
  ALTER TABLE "TeamSession"
    ADD COLUMN IF NOT EXISTS "timeNormalizedAt" TIMESTAMP(3);

  ALTER TABLE "TeamSession"
    ALTER COLUMN "timeNormalizedAt" SET DEFAULT CURRENT_TIMESTAMP;

  UPDATE "TeamSession" AS session
  SET "startsAt" = session."startsAt" AT TIME ZONE team."timezone" AT TIME ZONE 'UTC',
      "endsAt" = session."endsAt" AT TIME ZONE team."timezone" AT TIME ZONE 'UTC',
      "timeNormalizedAt" = CURRENT_TIMESTAMP
  FROM "Team" AS team, "Club" AS club
  WHERE session."teamId" = team.id
    AND session."clubId" = club.id
    AND session."createdByMembershipId" IS NOT NULL
    AND session."timeNormalizedAt" IS NULL
    AND NOT (club.slug = 'loadzone-demo' AND club.name = 'Loadzone Demo');
END
$$;
