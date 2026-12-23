-- Physical Tests: the attempts of each Player, test and civil day, and the tests planned in a Session. Additive only.

-- CreateEnum
CREATE TYPE "PhysicalTestKind" AS ENUM ('CMJ', 'SPRINT_10M', 'SPRINT_20M', 'HORIZONTAL_JUMP', 'BODY_WEIGHT');

-- CreateTable
CREATE TABLE "PhysicalTestResult" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "kind" "PhysicalTestKind" NOT NULL,
    "date" DATE NOT NULL,
    "attempts" DECIMAL(6,2)[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhysicalTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhysicalTestResult_playerId_kind_date_key" ON "PhysicalTestResult"("playerId", "kind", "date");

-- AddForeignKey
ALTER TABLE "PhysicalTestResult" ADD CONSTRAINT "PhysicalTestResult_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "SessionPhysicalTest" (
    "teamSessionId" TEXT NOT NULL,
    "kind" "PhysicalTestKind" NOT NULL,

    CONSTRAINT "SessionPhysicalTest_pkey" PRIMARY KEY ("teamSessionId","kind")
);

-- AddForeignKey
ALTER TABLE "SessionPhysicalTest" ADD CONSTRAINT "SessionPhysicalTest_teamSessionId_fkey" FOREIGN KEY ("teamSessionId") REFERENCES "TeamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
