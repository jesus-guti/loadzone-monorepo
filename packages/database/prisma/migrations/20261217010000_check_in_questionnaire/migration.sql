-- Check-in Questionnaire: Team-owned, immutable Versions of a PRE and a POST form,
-- with per-item answers. Additive only: DailyEntry metric columns stay and keep
-- being written as the load/care projection, so every existing reader works.
-- FormTemplate / FormQuestion / FormAssignment / FormSubmission / FormAnswer are
-- left in place (no longer written by the player app); drop them in a later migration.

-- CreateEnum
CREATE TYPE "CheckInForm" AS ENUM ('PRE', 'POST');

-- AlterTable
ALTER TABLE "DailyEntry" ADD COLUMN     "questionnaireVersionId" TEXT;

-- CreateTable
CREATE TABLE "CheckInQuestionnaire" (
    "id" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "liveVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckInQuestionnaire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionnaireVersion" (
    "id" TEXT NOT NULL,
    "questionnaireId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "presetCode" TEXT,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedByUserId" TEXT,

    CONSTRAINT "QuestionnaireVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionnaireItem" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "form" "CheckInForm" NOT NULL,
    "order" INTEGER NOT NULL,
    "questionKey" TEXT NOT NULL,
    "metricKey" TEXT,
    "type" "FormQuestionType" NOT NULL,
    "label" TEXT NOT NULL,
    "helpText" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "minValue" DECIMAL(65,30),
    "maxValue" DECIMAL(65,30),
    "step" DECIMAL(65,30),
    "options" JSONB,
    "presentation" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionnaireItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckInAnswer" (
    "id" TEXT NOT NULL,
    "dailyEntryId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckInAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CheckInQuestionnaire_teamId_key" ON "CheckInQuestionnaire"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "CheckInQuestionnaire_liveVersionId_key" ON "CheckInQuestionnaire"("liveVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionnaireVersion_questionnaireId_number_key" ON "QuestionnaireVersion"("questionnaireId", "number");

-- CreateIndex
CREATE INDEX "QuestionnaireItem_versionId_form_order_idx" ON "QuestionnaireItem"("versionId", "form", "order");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionnaireItem_versionId_form_questionKey_key" ON "QuestionnaireItem"("versionId", "form", "questionKey");

-- CreateIndex
CREATE INDEX "CheckInAnswer_itemId_idx" ON "CheckInAnswer"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "CheckInAnswer_dailyEntryId_itemId_key" ON "CheckInAnswer"("dailyEntryId", "itemId");

-- CreateIndex
CREATE INDEX "DailyEntry_questionnaireVersionId_idx" ON "DailyEntry"("questionnaireVersionId");

-- AddForeignKey
ALTER TABLE "DailyEntry" ADD CONSTRAINT "DailyEntry_questionnaireVersionId_fkey" FOREIGN KEY ("questionnaireVersionId") REFERENCES "QuestionnaireVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInQuestionnaire" ADD CONSTRAINT "CheckInQuestionnaire_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInQuestionnaire" ADD CONSTRAINT "CheckInQuestionnaire_liveVersionId_fkey" FOREIGN KEY ("liveVersionId") REFERENCES "QuestionnaireVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireVersion" ADD CONSTRAINT "QuestionnaireVersion_questionnaireId_fkey" FOREIGN KEY ("questionnaireId") REFERENCES "CheckInQuestionnaire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionnaireItem" ADD CONSTRAINT "QuestionnaireItem_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "QuestionnaireVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInAnswer" ADD CONSTRAINT "CheckInAnswer_dailyEntryId_fkey" FOREIGN KEY ("dailyEntryId") REFERENCES "DailyEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckInAnswer" ADD CONSTRAINT "CheckInAnswer_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "QuestionnaireItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Backfill: every Team gets a questionnaire whose Version 1 reproduces the forms
-- it uses today (its active team-level FormAssignment per moment, or the long
-- Preset when it has none). Duration is not a player question today: skipped.
-- ---------------------------------------------------------------------------

INSERT INTO "CheckInQuestionnaire" ("id", "teamId", "createdAt", "updatedAt")
SELECT 'ciq_' || t."id", t."id", now(), now()
FROM "Team" t;

INSERT INTO "QuestionnaireVersion" ("id", "questionnaireId", "number", "presetCode", "publishedAt")
SELECT 'qv1_' || t."id", 'ciq_' || t."id", 1, 'legacy-v1', now()
FROM "Team" t;

-- Team's current template per moment (latest active team-level assignment).
CREATE TEMP TABLE "_ciq_team_template" AS
SELECT DISTINCT ON (fa."teamId", fa."fillMoment")
  fa."teamId",
  CASE fa."fillMoment" WHEN 'PRE_SESSION' THEN 'PRE' ELSE 'POST' END AS "form",
  fa."templateId"
FROM "FormAssignment" fa
WHERE fa."teamId" IS NOT NULL
  AND fa."teamSessionId" IS NULL
  AND fa."isActive" = true
  AND fa."fillMoment" IN ('PRE_SESSION', 'POST_SESSION')
ORDER BY fa."teamId", fa."fillMoment", fa."createdAt" DESC;

-- Items copied from the assigned templates.
INSERT INTO "QuestionnaireItem" (
  "id", "versionId", "form", "order", "questionKey", "metricKey", "type",
  "label", "helpText", "required", "minValue", "maxValue", "step", "options", "createdAt"
)
SELECT
  'qi_' || md5(tt."teamId" || ':' || tt."form" || ':' || fq."id"),
  'qv1_' || tt."teamId",
  tt."form"::"CheckInForm",
  fq."order",
  COALESCE(fq."mappingKey", fq."key"),
  fq."mappingKey",
  fq."type",
  fq."label",
  fq."helpText",
  fq."required",
  fq."minValue",
  fq."maxValue",
  fq."step",
  fq."options",
  now()
FROM "_ciq_team_template" tt
JOIN "FormQuestion" fq ON fq."templateId" = tt."templateId"
WHERE COALESCE(fq."mappingKey", fq."key") <> 'duration';

-- Long Preset for any Team/moment with no assignment.
INSERT INTO "QuestionnaireItem" (
  "id", "versionId", "form", "order", "questionKey", "metricKey", "type",
  "label", "required", "minValue", "maxValue", "step", "createdAt"
)
SELECT
  'qi_' || md5(t."id" || ':' || p."form" || ':' || p."key"),
  'qv1_' || t."id",
  p."form"::"CheckInForm",
  p."order",
  p."key",
  p."key",
  p."type"::"FormQuestionType",
  p."label",
  true,
  p."min",
  p."max",
  p."step",
  now()
FROM "Team" t
CROSS JOIN (
  VALUES
    ('PRE', 1, 'recovery', 'SCALE', 'Recuperación (TQR)', 0, 10, 1),
    ('PRE', 2, 'energy', 'SCALE', 'Nivel de energía', 1, 5, 1),
    ('PRE', 3, 'soreness', 'SCALE', 'Agujetas / Dolor muscular', 1, 5, 1),
    ('PRE', 4, 'sleepHours', 'NUMBER', 'Horas de sueño', 0, 24, 0.5),
    ('PRE', 5, 'sleepQuality', 'SCALE', 'Calidad del sueño', 1, 5, 1),
    ('POST', 1, 'rpe', 'SCALE', 'Esfuerzo percibido (RPE - Borg)', 0, 10, 1)
) AS p("form", "order", "key", "type", "label", "min", "max", "step")
WHERE NOT EXISTS (
  SELECT 1 FROM "_ciq_team_template" tt
  WHERE tt."teamId" = t."id" AND tt."form" = p."form"
);

DROP TABLE "_ciq_team_template";

UPDATE "CheckInQuestionnaire" SET "liveVersionId" = 'qv1_' || "teamId";

-- Every existing DailyEntry belongs to Version 1 of its Season's Team.
UPDATE "DailyEntry" de
SET "questionnaireVersionId" = 'qv1_' || s."teamId"
FROM "Season" s
WHERE s."id" = de."seasonId";

-- Answers from the metric columns, onto the item of that metric (default form first).
INSERT INTO "CheckInAnswer" ("id", "dailyEntryId", "itemId", "value", "answeredAt", "updatedAt")
SELECT
  'ca_' || md5(m."entryId" || ':' || qi."id"),
  m."entryId",
  qi."id",
  m."value",
  COALESCE(m."filledAt", m."createdAt"),
  now()
FROM (
  SELECT de."id" AS "entryId", de."questionnaireVersionId" AS "versionId", de."createdAt",
         k."metric", k."defaultForm", k."value", k."filledAt"
  FROM "DailyEntry" de
  CROSS JOIN LATERAL (
    VALUES
      ('recovery', 'PRE', to_jsonb(de."recovery"), de."preFilledAt"),
      ('energy', 'PRE', to_jsonb(de."energy"), de."preFilledAt"),
      ('soreness', 'PRE', to_jsonb(de."soreness"), de."preFilledAt"),
      ('sleepHours', 'PRE', to_jsonb(de."sleepHours"), de."preFilledAt"),
      ('sleepQuality', 'PRE', to_jsonb(de."sleepQuality"), de."preFilledAt"),
      ('rpe', 'POST', to_jsonb(de."rpe"), de."postFilledAt")
  ) AS k("metric", "defaultForm", "value", "filledAt")
  WHERE de."questionnaireVersionId" IS NOT NULL
    AND k."value" IS NOT NULL
    AND k."value" <> 'null'::jsonb
) m
JOIN LATERAL (
  SELECT i."id"
  FROM "QuestionnaireItem" i
  WHERE i."versionId" = m."versionId" AND i."metricKey" = m."metric"
  ORDER BY (i."form"::text = m."defaultForm") DESC, i."form"
  LIMIT 1
) qi ON true;
