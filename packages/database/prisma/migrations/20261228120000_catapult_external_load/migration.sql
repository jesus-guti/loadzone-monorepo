CREATE TABLE "ExternalLoad" (
    "teamSessionId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "split" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "hsrZones" INTEGER[] NOT NULL,
    "minutesPlayed" INTEGER NOT NULL,
    "distanceM" DOUBLE PRECISION NOT NULL,
    "playerLoad" DOUBLE PRECISION NOT NULL,
    "hsrM" DOUBLE PRECISION NOT NULL,
    "zone5M" DOUBLE PRECISION NOT NULL,
    "accelerationsOver3" INTEGER NOT NULL,
    "decelerationsOver3" INTEGER NOT NULL,
    "topSpeedKmh" DOUBLE PRECISION NOT NULL,
    "recordingSeconds" INTEGER NOT NULL,
    "otherMetrics" JSONB NOT NULL,

    CONSTRAINT "ExternalLoad_pkey" PRIMARY KEY ("teamSessionId", "playerId", "split"),
    CONSTRAINT "ExternalLoad_split_check" CHECK ("split" IN ('all', '1st.half', '2nd.half')),
    CONSTRAINT "ExternalLoad_minutesPlayed_check" CHECK ("minutesPlayed" > 0)
);

CREATE TABLE "PlayerAlias" (
    "teamId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,

    CONSTRAINT "PlayerAlias_pkey" PRIMARY KEY ("teamId", "provider", "normalizedName")
);

CREATE INDEX "ExternalLoad_playerId_idx" ON "ExternalLoad"("playerId");
CREATE INDEX "PlayerAlias_playerId_idx" ON "PlayerAlias"("playerId");

ALTER TABLE "ExternalLoad" ADD CONSTRAINT "ExternalLoad_teamSessionId_fkey" FOREIGN KEY ("teamSessionId") REFERENCES "TeamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExternalLoad" ADD CONSTRAINT "ExternalLoad_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlayerAlias" ADD CONSTRAINT "PlayerAlias_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlayerAlias" ADD CONSTRAINT "PlayerAlias_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
