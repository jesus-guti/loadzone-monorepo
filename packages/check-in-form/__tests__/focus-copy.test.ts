import { describe, expect, it } from "vitest";
import {
  DEFAULT_AGE_BAND,
  FOCUS_COPY,
  isCareRelevantAnswer,
  resolveQuestionLabel,
  shouldShowAssistedPresence,
  shouldShowCareSilentNote,
} from "../focus-copy";

const PUNITIVE_STREAK_WORDS = /perd|romp|fall|culpa|urgencia/;

describe("DEFAULT_AGE_BAND", () => {
  it("defaults production to Guided until staff settings exist", () => {
    expect(DEFAULT_AGE_BAND).toBe("guided");
  });
});

describe("resolveQuestionLabel", () => {
  it("maps known mappingKeys to the Guided register", () => {
    expect(resolveQuestionLabel("energy", "guided", "Nivel de energía")).toBe(
      "¿Cómo está tu energía?"
    );
    expect(
      resolveQuestionLabel("soreness", "guided", "Agujetas / Dolor muscular")
    ).toBe("¿Agujetas?");
  });

  it("uses Assisted wording for care-relevant muscle pain", () => {
    expect(
      resolveQuestionLabel("soreness", "assisted", "Agujetas / Dolor muscular")
    ).toBe("¿Te duelen los músculos?");
  });

  it("uses denser Independent wording when a mapped string exists", () => {
    expect(
      resolveQuestionLabel("energy", "independent", "Nivel de energía")
    ).toBe("¿Tu energía?");
  });

  it("asks how demanding the session felt on Assisted and Guided RPE", () => {
    expect(
      resolveQuestionLabel("rpe", "assisted", "Esfuerzo percibido (RPE - Borg)")
    ).toBe("¿Qué tan exigente fue?");
    expect(
      resolveQuestionLabel("rpe", "guided", "Esfuerzo percibido (RPE - Borg)")
    ).toBe("¿Qué tan exigente fue?");
    expect(
      resolveQuestionLabel(
        "rpe",
        "independent",
        "Esfuerzo percibido (RPE - Borg)"
      )
    ).toBe("¿Esfuerzo (RPE)?");
  });

  it("shows the staff label for a renamed metric in every band", () => {
    for (const band of ["assisted", "guided", "independent"] as const) {
      expect(resolveQuestionLabel("energy", band, "¿Con ganas hoy?")).toBe(
        "¿Con ganas hoy?"
      );
    }
  });

  it("falls back to the template label for unknown keys", () => {
    expect(
      resolveQuestionLabel("customMood", "guided", "¿Cómo te sientes hoy?")
    ).toBe("¿Cómo te sientes hoy?");
    expect(resolveQuestionLabel(null, "guided", "Pregunta libre")).toBe(
      "Pregunta libre"
    );
  });
});

describe("parental see-only cues", () => {
  it("shows Assisted presence only for the Assisted band", () => {
    expect(shouldShowAssistedPresence("assisted")).toBe(true);
    expect(shouldShowAssistedPresence("guided")).toBe(false);
    expect(shouldShowAssistedPresence("independent")).toBe(false);
  });

  it("shows care silent note for Assisted/Guided when care fired", () => {
    expect(shouldShowCareSilentNote("assisted", true)).toBe(true);
    expect(shouldShowCareSilentNote("guided", true)).toBe(true);
    expect(shouldShowCareSilentNote("independent", true)).toBe(false);
    expect(shouldShowCareSilentNote("guided", false)).toBe(false);
  });

  it("treats high soreness as care-relevant", () => {
    expect(isCareRelevantAnswer("soreness", 4)).toBe(true);
    expect(isCareRelevantAnswer("soreness", 5)).toBe(true);
    expect(isCareRelevantAnswer("soreness", 3)).toBe(false);
    expect(isCareRelevantAnswer("energy", 5)).toBe(false);
    expect(isCareRelevantAnswer("soreness", null)).toBe(false);
  });
});

describe("FOCUS_COPY calm completion", () => {
  it("uses short Listo/Gracias voice without guilt", () => {
    expect(FOCUS_COPY.completionTitle.guided).toBe("¡Listo!");
    expect(FOCUS_COPY.completionBody.guided).toBe("Gracias.");
  });

  it("keeps Racha sheet copy Age Band–agnostic and calm at zero", () => {
    expect(FOCUS_COPY.streakSheetTitle).toBe("Racha");
    expect(FOCUS_COPY.streakSheetOpenLabel).toBe("Ver racha");
    expect(FOCUS_COPY.streakHero(0)).toBe("Racha de 0 días");
    expect(FOCUS_COPY.streakHero(7)).toBe("Racha de 7 días");
    expect(FOCUS_COPY.streakHero(0).toLowerCase()).not.toMatch(
      PUNITIVE_STREAK_WORDS
    );
  });

  it("describes the Team Session week with invitational count copy", () => {
    expect(FOCUS_COPY.streakWeekBanner(0)).toBe("Sin sesiones esta semana");
    expect(FOCUS_COPY.streakWeekBanner(1)).toBe("1 sesión esta semana");
    expect(FOCUS_COPY.streakWeekBanner(3)).toBe("3 sesiones esta semana");
  });
});
