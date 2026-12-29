CREATE TABLE "PlayerGoogleIdentity" (
    "playerId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,

    CONSTRAINT "PlayerGoogleIdentity_pkey" PRIMARY KEY ("playerId")
);

CREATE UNIQUE INDEX "PlayerGoogleIdentity_subject_key" ON "PlayerGoogleIdentity"("subject");

ALTER TABLE "PlayerGoogleIdentity" ADD CONSTRAINT "PlayerGoogleIdentity_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
