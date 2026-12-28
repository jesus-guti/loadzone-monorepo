import {
  isMetricKey,
  METRIC_CATALOG,
} from "@repo/database/check-in-questionnaire";
import type { AgeBand } from "./age-band";

export { type AgeBand, DEFAULT_AGE_BAND } from "./age-band";

/**
 * Thin adaptive overlay for metrics that keep their catalog label.
 * Renamed metrics and unknown questions keep the staff-authored label.
 */
const QUESTION_PROMPTS: Record<string, Record<AgeBand, string>> = {
  recovery: {
    assisted: "¿Cómo te has recuperado?",
    guided: "¿Cómo te has recuperado?",
    independent: "¿Recuperación?",
  },
  energy: {
    assisted: "¿Cómo está tu energía?",
    guided: "¿Cómo está tu energía?",
    independent: "¿Tu energía?",
  },
  soreness: {
    assisted: "¿Te duelen los músculos?",
    guided: "¿Agujetas?",
    independent: "¿Agujetas?",
  },
  sleepHours: {
    assisted: "¿Cuántas horas dormiste?",
    guided: "¿Horas de sueño?",
    independent: "¿Sueño (h)?",
  },
  sleepQuality: {
    assisted: "¿Cómo dormiste?",
    guided: "¿Cómo dormiste?",
    independent: "¿Calidad del sueño?",
  },
  rpe: {
    assisted: "¿Qué tan exigente fue?",
    guided: "¿Qué tan exigente fue?",
    independent: "¿Esfuerzo (RPE)?",
  },
};

export function resolveQuestionLabel(
  mappingKey: string | null,
  band: AgeBand,
  label: string
): string {
  if (!isMetricKey(mappingKey) || label !== METRIC_CATALOG[mappingKey].label) {
    return label;
  }
  return QUESTION_PROMPTS[mappingKey]?.[band] ?? label;
}

export function shouldShowAssistedPresence(band: AgeBand): boolean {
  return band === "assisted";
}

export function shouldShowCareSilentNote(
  band: AgeBand,
  careTriggered: boolean
): boolean {
  return careTriggered && band !== "independent";
}

/** Care-relevant threshold aligned with DD-05 soreness care flag. */
export function isCareRelevantAnswer(
  mappingKey: string,
  value: number | null
): boolean {
  if (value === null) {
    return false;
  }
  if (mappingKey === "soreness") {
    return value >= 4;
  }
  return false;
}

export const FOCUS_COPY = {
  completionTitle: {
    assisted: "¡Listo!",
    guided: "¡Listo!",
    independent: "Hecho",
  } as Record<AgeBand, string>,
  completionBody: {
    assisted: "Gracias.",
    guided: "Gracias.",
    independent: "Gracias.",
  } as Record<AgeBand, string>,
  assistedPresence: "Un adulto puede acompañarte.",
  careSilentNote: "El club puede enterarse.",
  /** Header pill → Racha sheet (Age Band–agnostic chrome). */
  streakSheetTitle: "Racha",
  streakSheetOpenLabel: "Ver racha",
  streakHero: (n: number): string => `Racha de ${n} días`,
  /**
   * Racha sheet week banner — same Monday–Sunday Team Session week as the row.
   * Count is invitational; empty weeks stay calm (not a title list).
   */
  streakWeekBanner: (sessionCount: number): string => {
    if (sessionCount <= 0) {
      return "Sin sesiones esta semana";
    }
    if (sessionCount === 1) {
      return "1 sesión esta semana";
    }
    return `${sessionCount} sesiones esta semana`;
  },
  /** Calm restart after an unexcused miss — no guilt framing. */
  stepOf: (current: number, total: number): string => `${current}/${total}`,
  save: "Guardar",
  saving: "Guardando…",
  remainingOne: "Falta 1 respuesta",
  remainingMany: (n: number): string => `Faltan ${n} respuestas`,
  preDoneTitle: "Pre-sesión lista",
  preDoneBody: "Cuando termines, sigue con post-sesión.",
  postDoneTitle: "Post-sesión lista",
  postDoneBody: (firstName: string): string => `Buen trabajo, ${firstName}.`,
  editPre: "Editar pre-sesión",
  editPost: "Editar post-sesión",
  goPost: "Ir a post-sesión",
  pastDateDone: "Pre y post registradas para esta fecha.",
} as const;
