import type {
  QuestionnaireItemDraft,
  QuestionType,
  ScalePresentation,
  SelectOption,
} from "@repo/database/check-in-questionnaire";

/** One question of the live (or the day's) Questionnaire Version, as the player sees it. */
export type CheckInQuestion = {
  readonly id: string;
  /** Stable key; also the answer's form field (`answer:<key>`). */
  readonly key: string;
  readonly label: string;
  readonly helpText: string | null;
  readonly type: QuestionType;
  /** WellnessMetric key, or null for a Custom Question. */
  readonly mappingKey: string | null;
  readonly required: boolean;
  readonly minValue: number | null;
  readonly maxValue: number | null;
  readonly step: number | null;
  readonly options: readonly SelectOption[] | null;
  readonly presentation: ScalePresentation | null;
};

/** One form (PRE or POST) of a Questionnaire Version. `id` is the Version id. */
export type PlayerFormTemplate = {
  readonly id: string;
  readonly name: string;
  readonly form: "PRE" | "POST";
  readonly questions: readonly CheckInQuestion[];
};

export type CheckInAnswerValue = number | string | boolean;

export function answerFieldName(key: string): string {
  return `answer:${key}`;
}

export function toCheckInQuestion(
  item: QuestionnaireItemDraft,
  id: string
): CheckInQuestion {
  return {
    id,
    key: item.questionKey,
    label: item.label,
    helpText: item.helpText ?? null,
    type: item.type,
    mappingKey: item.metricKey,
    required: item.required,
    minValue: item.min ?? null,
    maxValue: item.max ?? null,
    step: item.step ?? null,
    options: item.options ?? null,
    presentation: item.presentation ?? null,
  };
}
