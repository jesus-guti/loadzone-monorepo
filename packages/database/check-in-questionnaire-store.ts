/**
 * Persistence for the Check-in Questionnaire. Takes the Prisma client as an
 * argument so the apps, the seeds and the CLI scripts share one code path.
 */

import {
  CHECK_IN_FORMS,
  type CheckInFormKey,
  isMetricKey,
  normalizeQuestionnaireDraft,
  type PresetCode,
  presetDraft,
  type QuestionnaireDraft,
  type QuestionnaireItemDraft,
  type ScalePresentation,
  type SelectOption,
  validateQuestionnaireDraft,
} from "./check-in-questionnaire";
import type { Prisma, PrismaClient } from "./generated/client";

type Db = PrismaClient | Prisma.TransactionClient;

export const questionnaireItemSelect = {
  id: true,
  form: true,
  order: true,
  questionKey: true,
  metricKey: true,
  type: true,
  label: true,
  helpText: true,
  required: true,
  minValue: true,
  maxValue: true,
  step: true,
  options: true,
  presentation: true,
} as const satisfies Prisma.QuestionnaireItemSelect;

type ItemRow = Prisma.QuestionnaireItemGetPayload<{
  select: typeof questionnaireItemSelect;
}>;

export type VersionItem = QuestionnaireItemDraft & {
  id: string;
  form: CheckInFormKey;
  order: number;
};

export type LoadedVersion = {
  id: string;
  number: number;
  publishedAt: Date;
  presetCode: string | null;
  forms: Record<CheckInFormKey, VersionItem[]>;
};

function toNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : Number(value);
}

function toOptions(value: Prisma.JsonValue | null): SelectOption[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.flatMap((entry) => {
    if (
      entry &&
      typeof entry === "object" &&
      !Array.isArray(entry) &&
      typeof entry.value === "string" &&
      typeof entry.label === "string"
    ) {
      return [{ value: entry.value, label: entry.label }];
    }
    return [];
  });
}

function toPresentation(
  value: Prisma.JsonValue | null
): ScalePresentation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const kind = value.kind;
  if (kind !== "digits" && kind !== "icons" && kind !== "letters") {
    return null;
  }
  return value as unknown as ScalePresentation;
}

export function toVersionItem(row: ItemRow): VersionItem {
  return {
    id: row.id,
    form: row.form,
    order: row.order,
    questionKey: row.questionKey,
    metricKey: isMetricKey(row.metricKey) ? row.metricKey : null,
    type: row.type,
    label: row.label,
    helpText: row.helpText,
    required: row.required,
    min: toNumber(row.minValue),
    max: toNumber(row.maxValue),
    step: toNumber(row.step),
    options: toOptions(row.options),
    presentation: toPresentation(row.presentation),
  };
}

export function versionToDraft(version: LoadedVersion): QuestionnaireDraft {
  const strip = ({
    id: _id,
    form: _form,
    order: _order,
    ...item
  }: VersionItem) => item;
  return {
    PRE: version.forms.PRE.map(strip),
    POST: version.forms.POST.map(strip),
  };
}

export async function loadQuestionnaireVersion(
  db: Db,
  versionId: string
): Promise<LoadedVersion | null> {
  const version = await db.questionnaireVersion.findUnique({
    where: { id: versionId },
    select: {
      id: true,
      number: true,
      publishedAt: true,
      presetCode: true,
      items: {
        orderBy: [{ form: "asc" }, { order: "asc" }],
        select: questionnaireItemSelect,
      },
    },
  });
  if (!version) {
    return null;
  }
  const items = version.items.map(toVersionItem);
  return {
    id: version.id,
    number: version.number,
    publishedAt: version.publishedAt,
    presetCode: version.presetCode,
    forms: {
      PRE: items.filter((item) => item.form === "PRE"),
      POST: items.filter((item) => item.form === "POST"),
    },
  };
}

function itemRows(draft: QuestionnaireDraft) {
  return CHECK_IN_FORMS.flatMap((form) =>
    draft[form].map((item, index) => ({
      form,
      order: index + 1,
      questionKey: item.questionKey,
      metricKey: item.metricKey,
      type: item.type,
      label: item.label,
      helpText: item.helpText ?? null,
      required: item.required,
      minValue: item.min ?? null,
      maxValue: item.max ?? null,
      step: item.step ?? null,
      options: (item.options ?? undefined) as Prisma.InputJsonValue | undefined,
      presentation: (item.presentation ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
    }))
  );
}

export class QuestionnaireDraftError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super(issues.join(" "));
    this.issues = issues;
  }
}

/**
 * Publishes a new immutable Version and makes it live. Never edits an existing
 * Version. Must run inside a transaction when the caller writes anything else.
 */
export async function publishQuestionnaireVersion(
  db: Db,
  input: {
    teamId: string;
    draft: QuestionnaireDraft;
    publishedByUserId?: string | null;
    presetCode?: string | null;
  }
): Promise<{ versionId: string; number: number }> {
  const draft = normalizeQuestionnaireDraft(input.draft);
  const issues = validateQuestionnaireDraft(draft);
  if (issues.length > 0) {
    throw new QuestionnaireDraftError(issues.map((issue) => issue.message));
  }
  const questionnaire = await db.checkInQuestionnaire.upsert({
    where: { teamId: input.teamId },
    create: { teamId: input.teamId },
    update: {},
    select: { id: true },
  });
  const last = await db.questionnaireVersion.findFirst({
    where: { questionnaireId: questionnaire.id },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const number = (last?.number ?? 0) + 1;
  const version = await db.questionnaireVersion.create({
    data: {
      questionnaireId: questionnaire.id,
      number,
      presetCode: input.presetCode ?? null,
      publishedByUserId: input.publishedByUserId ?? null,
      items: { create: itemRows(draft) },
    },
    select: { id: true },
  });
  await db.checkInQuestionnaire.update({
    where: { id: questionnaire.id },
    data: { liveVersionId: version.id },
  });
  return { versionId: version.id, number };
}

/**
 * Returns the Team's live Version id, creating the questionnaire from a Preset
 * the first time (new Teams, or databases that predate the migration's backfill).
 */
export async function ensureLiveQuestionnaireVersion(
  db: PrismaClient,
  teamId: string,
  preset: PresetCode = "long"
): Promise<string> {
  const existing = await db.checkInQuestionnaire.findUnique({
    where: { teamId },
    select: { liveVersionId: true },
  });
  if (existing?.liveVersionId) {
    return existing.liveVersionId;
  }
  return db.$transaction(async (tx) => {
    const again = await tx.checkInQuestionnaire.findUnique({
      where: { teamId },
      select: { liveVersionId: true },
    });
    if (again?.liveVersionId) {
      return again.liveVersionId;
    }
    const { versionId } = await publishQuestionnaireVersion(tx, {
      teamId,
      draft: presetDraft(preset),
      presetCode: preset,
    });
    return versionId;
  });
}

export type VersionSummary = {
  id: string;
  number: number;
  publishedAt: Date;
  presetCode: string | null;
  isLive: boolean;
  preCount: number;
  postCount: number;
  entryCount: number;
};

export async function listQuestionnaireVersions(
  db: Db,
  teamId: string
): Promise<VersionSummary[]> {
  const questionnaire = await db.checkInQuestionnaire.findUnique({
    where: { teamId },
    select: {
      liveVersionId: true,
      versions: {
        orderBy: { number: "desc" },
        select: {
          id: true,
          number: true,
          publishedAt: true,
          presetCode: true,
          items: { select: { form: true } },
          _count: { select: { dailyEntries: true } },
        },
      },
    },
  });
  if (!questionnaire) {
    return [];
  }
  return questionnaire.versions.map((version) => ({
    id: version.id,
    number: version.number,
    publishedAt: version.publishedAt,
    presetCode: version.presetCode,
    isLive: version.id === questionnaire.liveVersionId,
    preCount: version.items.filter((item) => item.form === "PRE").length,
    postCount: version.items.filter((item) => item.form === "POST").length,
    entryCount: version._count.dailyEntries,
  }));
}
