-- Physical Test results: one value per Player, test and civil day. Additive only.

-- CreateEnum
CREATE TYPE "PhysicalTestKind" AS ENUM ('CMJ', 'SPRINT_10M', 'SPRINT_20M', 'VERTICAL_JUMP', 'HORIZONTAL_JUMP', 'BODY_WEIGHT');

-- CreateTable
CREATE TABLE "PhysicalTestResult" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "kind" "PhysicalTestKind" NOT NULL,
    "date" DATE NOT NULL,
    "value" DECIMAL(6,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhysicalTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhysicalTestResult_playerId_kind_date_key" ON "PhysicalTestResult"("playerId", "kind", "date");

-- AddForeignKey
ALTER TABLE "PhysicalTestResult" ADD CONSTRAINT "PhysicalTestResult_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
