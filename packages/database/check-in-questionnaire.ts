/**
 * Check-in Questionnaire domain rules (pure, no database).
 *
 * A Team owns one questionnaire. Each published Questionnaire Version is an
 * immutable snapshot of a PRE and a POST form. Items with a `metricKey` are
 * WellnessMetrics: their type and range are locked by METRIC_CATALOG, because
 * load, care alerts and charts read them through the DailyEntry columns.
 * Items without one are Custom Questions: stored and exported, never in load math.
 */

import { z } from "zod";

export const CHECK_IN_FORMS = ["PRE", "POST"] as const;
export type CheckInFormKey = (typeof CHECK_IN_FORMS)[number];

export const QUESTION_TYPES = [
  "SCALE",
  "NUMBER",
  "BOOLEAN",
  "TEXT",
  "SINGLE_SELECT",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Where a metric's value comes from. `external` is reserved for integrations (Catapult and similar). */
export type MetricSource = "check_in" | "external";

export type MetricDefinition = {
  readonly key: MetricKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly type: "SCALE" | "NUMBER";
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Form whose answer feeds load/care when the metric sits on both forms. */
  readonly defaultForm: CheckInFormKey;
  readonly source: MetricSource;
  readonly description: string;
};

export const METRIC_KEYS = [
  "recovery",
  "energy",
  "soreness",
  "sleepHours",
  "sleepQuality",
  "rpe",
  "duration",
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export const METRIC_CATALOG: Readonly<Record<MetricKey, MetricDefinition>> = {
  recovery: {
    key: "recovery",
    label: "Recuperación (TQR)",
    shortLabel: "Recuperación",
    type: "SCALE",
    min: 0,
    max: 10,
    step: 1,
    defaultForm: "PRE",
    source: "check_in",
    description: "Escala TQR 0–10. Alimenta alertas y gráficas de bienestar.",
  },
  energy: {
    key: "energy",
    label: "Nivel de energía",
    shortLabel: "Energía",
    type: "SCALE",
    min: 1,
    max: 5,
    step: 1,
    defaultForm: "PRE",
    source: "check_in",
    description: "Escala 1–5 con iconos de batería.",
  },
  soreness: {
    key: "soreness",
    label: "Agujetas / Dolor muscular",
    shortLabel: "Agujetas",
    type: "SCALE",
    min: 1,
    max: 5,
    step: 1,
    defaultForm: "PRE",
    source: "check_in",
    description: "Escala 1–5. El 5 avisa a fisioterapia.",
  },
  sleepHours: {
    key: "sleepHours",
    label: "Horas de sueño",
    shortLabel: "Sueño (h)",
    type: "NUMBER",
    min: 0,
    max: 24,
    step: 0.5,
    defaultForm: "PRE",
    source: "check_in",
    description: "Horas, de media en media hora.",
  },
  sleepQuality: {
    key: "sleepQuality",
    label: "Calidad del sueño",
    shortLabel: "Calidad sueño",
    type: "SCALE",
    min: 1,
    max: 5,
    step: 1,
    defaultForm: "PRE",
    source: "check_in",
    description: "Escala 1–5.",
  },
  rpe: {
    key: "rpe",
    label: "Esfuerzo percibido (RPE - Borg)",
    shortLabel: "RPE",
    type: "SCALE",
    min: 0,
    max: 10,
    step: 1,
    defaultForm: "POST",
    source: "check_in",
    description: "Escala de Borg 0–10. Con los minutos da la carga (sRPE).",
  },
  duration: {
    key: "duration",
    label: "Duración de la sesión (min)",
    shortLabel: "Duración",
    type: "NUMBER",
    min: 0,
    max: 300,
    step: 1,
    defaultForm: "POST",
    source: "check_in",
    description:
      "Opcional. Solo se usa si la sesión no tiene minutos registrados.",
  },
};

export function isMetricKey(value: unknown): value is MetricKey {
  return (
    typeof value === "string" &&
    (METRIC_KEYS as readonly string[]).includes(value)
  );
}

export type SelectOption = { value: string; label: string };

export const scalePresentationSchema = z.object({
  kind: z.enum(["digits", "icons", "letters"]),
  icon: z.enum(["star", "heart", "bolt", "smile", "colorFaces"]).optional(),
  lowLabel: z.string().max(40).optional(),
  highLabel: z.string().max(40).optional(),
});

export type ScalePresentation = z.infer<typeof scalePresentationSchema>;

/** The colour scale takes its texts from the item's options, not lowLabel and highLabel. */
export function usesColorFaces(
  presentation: ScalePresentation | null | undefined
): boolean {
  return presentation?.kind === "icons" && presentation.icon === "colorFaces";
}

/** One item of an unpublished edit (or of a published Version, read back). */
export type QuestionnaireItemDraft = {
  questionKey: string;
  metricKey: MetricKey | null;
  type: QuestionType;
  label: string;
  helpText?: string | null;
  required: boolean;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  options?: SelectOption[] | null;
  presentation?: ScalePresentation | null;
};

export type QuestionnaireDraft = {
  PRE: QuestionnaireItemDraft[];
  POST: QuestionnaireItemDraft[];
};

export const PRESET_CODES = ["long", "short"] as const;
export type PresetCode = (typeof PRESET_CODES)[number];

export const PRESET_LABELS: Record<PresetCode, string> = {
  long: "Completo (wellness + RPE)",
  short: "Corto (recuperación + RPE)",
};

export function metricItem(key: MetricKey): QuestionnaireItemDraft {
  const metric = METRIC_CATALOG[key];
  return {
    questionKey: key,
    metricKey: key,
    type: metric.type,
    label: metric.label,
    helpText: null,
    required: key !== "duration",
    min: metric.min,
    max: metric.max,
    step: metric.step,
    options: null,
    presentation: null,
  };
}

export function presetDraft(code: PresetCode): QuestionnaireDraft {
  if (code === "short") {
    return { PRE: [metricItem("recovery")], POST: [metricItem("rpe")] };
  }
  return {
    PRE: [
      metricItem("recovery"),
      metricItem("energy"),
      metricItem("soreness"),
      metricItem("sleepHours"),
      metricItem("sleepQuality"),
    ],
    POST: [metricItem("rpe")],
  };
}

const CUSTOM_KEY_PATTERN = /^q_[a-z0-9]{4,32}$/;
const SCALE_MIN_STEPS = 2;
const SCALE_MAX_STEPS = 11;
const LABEL_MAX = 140;
const HELP_MAX = 280;
const OPTION_MAX = 12;

/** Every value of a Custom Question scale, or null while its range is not valid. */
export function scaleValues(
  min: number | null | undefined,
  max: number | null | undefined
): number[] | null {
  if (
    min == null ||
    max == null ||
    !Number.isInteger(min) ||
    !Number.isInteger(max)
  ) {
    return null;
  }
  const steps = max - min + 1;
  if (steps < SCALE_MIN_STEPS || steps > SCALE_MAX_STEPS) {
    return null;
  }
  return Array.from({ length: steps }, (_, index) => min + index);
}

export function newCustomQuestionKey(
  random: () => number = Math.random
): string {
  let key = "q_";
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  for (let index = 0; index < 10; index += 1) {
    key += alphabet[Math.floor(random() * alphabet.length)];
  }
  return key;
}

export type DraftIssue = {
  form: CheckInFormKey | null;
  index: number | null;
  message: string;
};

function validateCustomItem(item: QuestionnaireItemDraft): string | null {
  if (!CUSTOM_KEY_PATTERN.test(item.questionKey)) {
    return "Identificador de pregunta no válido.";
  }
  if (item.type === "SCALE") {
    const { min, max } = item;
    if (
      min == null ||
      max == null ||
      !Number.isInteger(min) ||
      !Number.isInteger(max)
    ) {
      return "La escala necesita un mínimo y un máximo enteros.";
    }
    const steps = max - min + 1;
    if (steps < SCALE_MIN_STEPS || steps > SCALE_MAX_STEPS) {
      return `La escala debe tener entre ${SCALE_MIN_STEPS} y ${SCALE_MAX_STEPS} valores.`;
    }
  }
  if (item.type === "NUMBER") {
    const { min, max } = item;
    if (min != null && max != null && min >= max) {
      return "El mínimo debe ser menor que el máximo.";
    }
    if (item.step != null && item.step <= 0) {
      return "El paso debe ser mayor que 0.";
    }
  }
  if (item.type === "SINGLE_SELECT") {
    const options = item.options ?? [];
    if (options.length < 2) {
      return "Añade al menos dos opciones.";
    }
    if (options.length > OPTION_MAX) {
      return `Máximo ${OPTION_MAX} opciones.`;
    }
    const labels = options.map((option) => option.label.trim());
    if (labels.some((label) => label.length === 0)) {
      return "Las opciones no pueden estar vacías.";
    }
    const values = new Set(options.map((option) => option.value));
    if (values.size !== options.length) {
      return "Hay opciones repetidas.";
    }
  }
  return null;
}

/** Rules a draft must meet before it can be published. Empty list = publishable. */
export function validateQuestionnaireDraft(
  draft: QuestionnaireDraft
): DraftIssue[] {
  const issues: DraftIssue[] = [];
  if (draft.PRE.length + draft.POST.length === 0) {
    issues.push({
      form: null,
      index: null,
      message: "El cuestionario necesita al menos una pregunta.",
    });
  }
  for (const form of CHECK_IN_FORMS) {
    const seen = new Set<string>();
    draft[form].forEach((item, index) => {
      const push = (message: string) => issues.push({ form, index, message });
      if (seen.has(item.questionKey)) {
        push("Esta pregunta ya está en este formulario.");
      }
      seen.add(item.questionKey);
      const label = item.label.trim();
      if (label.length === 0) {
        push("La pregunta necesita un texto.");
      } else if (label.length > LABEL_MAX) {
        push(`Máximo ${LABEL_MAX} caracteres.`);
      }
      if ((item.helpText ?? "").length > HELP_MAX) {
        push(`La ayuda admite ${HELP_MAX} caracteres como máximo.`);
      }
      if (item.metricKey !== null) {
        if (
          !isMetricKey(item.metricKey) ||
          item.questionKey !== item.metricKey
        ) {
          push("Métrica desconocida.");
        }
        return;
      }
      const customIssue = validateCustomItem(item);
      if (customIssue) {
        push(customIssue);
      }
    });
  }
  return issues;
}

/**
 * Locks every metric item to the catalog (type, range, step) and trims text.
 * Staff may rename a metric and mark it optional; they cannot change what is stored.
 */
export function normalizeQuestionnaireDraft(
  draft: QuestionnaireDraft
): QuestionnaireDraft {
  const normalize = (item: QuestionnaireItemDraft): QuestionnaireItemDraft => {
    const base = {
      ...item,
      label: item.label.trim(),
      helpText: item.helpText?.trim() ? item.helpText.trim() : null,
    };
    if (item.metricKey !== null && isMetricKey(item.metricKey)) {
      const metric = METRIC_CATALOG[item.metricKey];
      return {
        ...base,
        questionKey: metric.key,
        type: metric.type,
        min: metric.min,
        max: metric.max,
        step: metric.step,
        options: null,
        presentation: null,
      };
    }
    if (item.type === "SCALE") {
      const values = scaleValues(item.min, item.max) ?? [];
      const options = (item.options ?? [])
        .map((option) => ({
          value: option.value,
          label: option.label.trim(),
        }))
        .filter(
          (option) => option.label && values.includes(Number(option.value))
        );
      return {
        ...base,
        step: 1,
        options: options.length > 0 ? options : null,
      };
    }
    if (item.type === "SINGLE_SELECT") {
      return {
        ...base,
        min: null,
        max: null,
        step: null,
        presentation: null,
        options: (item.options ?? []).map((option) => ({
          value: option.value,
          label: option.label.trim(),
        })),
      };
    }
    if (item.type === "NUMBER") {
      return { ...base, options: null, presentation: null };
    }
    return {
      ...base,
      min: null,
      max: null,
      step: null,
      options: null,
      presentation: null,
    };
  };
  return { PRE: draft.PRE.map(normalize), POST: draft.POST.map(normalize) };
}

/**
 * For each metric on a Version, the form whose answer feeds the DailyEntry column:
 * its default form when placed there, otherwise its only placement.
 */
export function resolveMetricSourceForms(
  draft: Pick<QuestionnaireDraft, "PRE" | "POST">
): Partial<Record<MetricKey, CheckInFormKey>> {
  const result: Partial<Record<MetricKey, CheckInFormKey>> = {};
  for (const key of METRIC_KEYS) {
    const onPre = draft.PRE.some((item) => item.metricKey === key);
    const onPost = draft.POST.some((item) => item.metricKey === key);
    if (!(onPre || onPost)) {
      continue;
    }
    const defaultForm = METRIC_CATALOG[key].defaultForm;
    if (onPre && onPost) {
      result[key] = defaultForm;
    } else {
      result[key] = onPre ? "PRE" : "POST";
    }
  }
  return result;
}

export type AnswerValue = number | string | boolean;

/** Parses one raw form value against its item. null = no answer. Throws nothing. */
export function parseAnswer(
  item: Pick<QuestionnaireItemDraft, "type" | "min" | "max" | "options">,
  raw: unknown
): { ok: true; value: AnswerValue | null } | { ok: false } {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  const text = String(raw).trim();
  if (text.length === 0) {
    return { ok: true, value: null };
  }
  switch (item.type) {
    case "SCALE":
    case "NUMBER": {
      const value = Number(text);
      if (!Number.isFinite(value)) {
        return { ok: false };
      }
      if (item.min != null && value < item.min) {
        return { ok: false };
      }
      if (item.max != null && value > item.max) {
        return { ok: false };
      }
      if (item.type === "SCALE" && !Number.isInteger(value)) {
        return { ok: false };
      }
      return { ok: true, value };
    }
    case "BOOLEAN":
      if (text === "true" || text === "false") {
        return { ok: true, value: text === "true" };
      }
      return { ok: false };
    case "SINGLE_SELECT": {
      const options = item.options ?? [];
      return options.some((option) => option.value === text)
        ? { ok: true, value: text }
        : { ok: false };
    }
    default:
      return text.length > 2000 ? { ok: false } : { ok: true, value: text };
  }
}

export type ProjectedMetrics = Partial<Record<MetricKey, number>>;

/** Metric values the save of `form` writes onto DailyEntry columns. */
export function projectMetrics(input: {
  draft: Pick<QuestionnaireDraft, "PRE" | "POST">;
  form: CheckInFormKey;
  answers: ReadonlyMap<string, AnswerValue | null>;
}): ProjectedMetrics {
  const sources = resolveMetricSourceForms(input.draft);
  const projected: ProjectedMetrics = {};
  for (const item of input.draft[input.form]) {
    if (item.metricKey === null || sources[item.metricKey] !== input.form) {
      continue;
    }
    const value = input.answers.get(item.questionKey);
    if (typeof value === "number") {
      projected[item.metricKey] = value;
    }
  }
  return projected;
}

/** What a staff member sees before publishing: what changes against the live Version. */
export function summarizeDraftChanges(
  live: QuestionnaireDraft | null,
  draft: QuestionnaireDraft
): { added: string[]; removed: string[]; changed: boolean } {
  const describe = (d: QuestionnaireDraft | null) =>
    new Map(
      d
        ? CHECK_IN_FORMS.flatMap((form) =>
            d[form].map(
              (item) => [`${form}:${item.questionKey}`, item.label] as const
            )
          )
        : []
    );
  const before = describe(live);
  const after = describe(draft);
  const added = [...after.entries()]
    .filter(([key]) => !before.has(key))
    .map(([, label]) => label);
  const removed = [...before.entries()]
    .filter(([key]) => !after.has(key))
    .map(([, label]) => label);
  const changed =
    JSON.stringify(
      normalizeQuestionnaireDraft(live ?? { PRE: [], POST: [] })
    ) !== JSON.stringify(normalizeQuestionnaireDraft(draft));
  return { added, removed, changed };
}

const optionSchema = z.object({
  value: z.string().min(1).max(64),
  label: z.string().max(80),
});

const itemSchema = z.object({
  questionKey: z.string().min(1).max(64),
  metricKey: z.enum(METRIC_KEYS).nullable(),
  type: z.enum(QUESTION_TYPES),
  label: z.string().max(400),
  helpText: z.string().max(1000).nullable().optional(),
  required: z.boolean(),
  min: z.number().finite().nullable().optional(),
  max: z.number().finite().nullable().optional(),
  step: z.number().finite().nullable().optional(),
  options: z.array(optionSchema).max(40).nullable().optional(),
  presentation: scalePresentationSchema.nullable().optional(),
});

/** Shape check for drafts arriving from the staff builder. */
export const questionnaireDraftSchema = z.object({
  PRE: z.array(itemSchema).max(30),
  POST: z.array(itemSchema).max(30),
});
