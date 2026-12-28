import { describe, expect, it } from "vitest";
import {
  metricItem,
  newCustomQuestionKey,
  normalizeQuestionnaireDraft,
  parseAnswer,
  presetDraft,
  projectMetrics,
  type QuestionnaireItemDraft,
  resolveMetricSourceForms,
  summarizeDraftChanges,
  validateQuestionnaireDraft,
} from "../check-in-questionnaire";

function custom(
  overrides: Partial<QuestionnaireItemDraft> = {}
): QuestionnaireItemDraft {
  return {
    questionKey: "q_abcd1234",
    metricKey: null,
    type: "SCALE",
    label: "¿Cómo de motivado estás?",
    required: true,
    min: 1,
    max: 5,
    step: 1,
    ...overrides,
  };
}

describe("presets", () => {
  it("long preset is today's full opinionated set", () => {
    const draft = presetDraft("long");
    expect(draft.PRE.map((item) => item.questionKey)).toEqual([
      "recovery",
      "energy",
      "soreness",
      "sleepHours",
      "sleepQuality",
    ]);
    expect(draft.POST.map((item) => item.questionKey)).toEqual(["rpe"]);
    expect(validateQuestionnaireDraft(draft)).toEqual([]);
  });

  it("short preset omits most wellness metrics", () => {
    const draft = presetDraft("short");
    expect(draft.PRE.map((item) => item.questionKey)).toEqual(["recovery"]);
    expect(validateQuestionnaireDraft(draft)).toEqual([]);
  });
});

describe("validateQuestionnaireDraft", () => {
  it("rejects a questionnaire with no questions", () => {
    expect(validateQuestionnaireDraft({ PRE: [], POST: [] })).toHaveLength(1);
  });

  it("allows one empty form (that fill moment is not owed)", () => {
    expect(
      validateQuestionnaireDraft({ PRE: [], POST: [metricItem("rpe")] })
    ).toEqual([]);
  });

  it("rejects the same question twice on one form but allows it on both", () => {
    const twiceOnPre = validateQuestionnaireDraft({
      PRE: [custom(), custom()],
      POST: [],
    });
    expect(twiceOnPre.map((issue) => issue.message)).toContain(
      "Esta pregunta ya está en este formulario."
    );
    expect(
      validateQuestionnaireDraft({ PRE: [custom()], POST: [custom()] })
    ).toEqual([]);
  });

  it("caps custom scales at 2–11 steps", () => {
    expect(
      validateQuestionnaireDraft({
        PRE: [custom({ min: 1, max: 1 })],
        POST: [],
      })
    ).toHaveLength(1);
    expect(
      validateQuestionnaireDraft({
        PRE: [custom({ min: 0, max: 10 })],
        POST: [],
      })
    ).toEqual([]);
    expect(
      validateQuestionnaireDraft({
        PRE: [custom({ min: 0, max: 11 })],
        POST: [],
      })
    ).toHaveLength(1);
  });

  it("needs two distinct options on a single select", () => {
    const one = custom({
      type: "SINGLE_SELECT",
      options: [{ value: "a", label: "Fácil" }],
    });
    const two = custom({
      type: "SINGLE_SELECT",
      options: [
        { value: "a", label: "Fácil" },
        { value: "b", label: "Difícil" },
      ],
    });
    expect(validateQuestionnaireDraft({ PRE: [one], POST: [] })).toHaveLength(
      1
    );
    expect(validateQuestionnaireDraft({ PRE: [two], POST: [] })).toEqual([]);
  });

  it("rejects empty labels and malformed custom keys", () => {
    const issues = validateQuestionnaireDraft({
      PRE: [custom({ label: "  " }), custom({ questionKey: "recovery2" })],
      POST: [],
    });
    expect(issues).toHaveLength(2);
  });
});

describe("normalizeQuestionnaireDraft", () => {
  it("keeps only labelled scale values inside the range", () => {
    const [item] = normalizeQuestionnaireDraft({
      PRE: [
        custom({
          min: 1,
          max: 3,
          options: [
            { value: "0", label: "Fuera" },
            { value: "1", label: "  Mal  " },
            { value: "2", label: "   " },
            { value: "2.5", label: "Medio" },
            { value: "3", label: "Bien" },
            { value: "4", label: "Fuera" },
          ],
        }),
      ],
      POST: [],
    }).PRE;
    expect(item.options).toEqual([
      { value: "1", label: "Mal" },
      { value: "3", label: "Bien" },
    ]);
  });

  it("stores no scale options when none has a label", () => {
    const [item] = normalizeQuestionnaireDraft({
      PRE: [custom({ options: [{ value: "1", label: " " }] })],
      POST: [],
    }).PRE;
    expect(item.options).toBeNull();
  });

  it("locks a metric's type and range to the catalog but keeps its label", () => {
    const tampered: QuestionnaireItemDraft = {
      ...metricItem("energy"),
      label: "Energía hoy ",
      min: 1,
      max: 10,
      type: "NUMBER",
    };
    const [item] = normalizeQuestionnaireDraft({
      PRE: [tampered],
      POST: [],
    }).PRE;
    expect(item).toMatchObject({
      label: "Energía hoy",
      type: "SCALE",
      min: 1,
      max: 5,
    });
  });
});

describe("metric source forms", () => {
  it("uses the default form when a metric sits on both forms", () => {
    const draft = {
      PRE: [metricItem("soreness")],
      POST: [metricItem("soreness"), metricItem("rpe")],
    };
    expect(resolveMetricSourceForms(draft)).toEqual({
      soreness: "PRE",
      rpe: "POST",
    });
  });

  it("uses the only placement when the metric moved off its default form", () => {
    const draft = { PRE: [metricItem("rpe")], POST: [] };
    expect(resolveMetricSourceForms(draft)).toEqual({ rpe: "PRE" });
  });
});

describe("projectMetrics", () => {
  it("writes only metrics whose source is the saved form", () => {
    const draft = {
      PRE: [metricItem("soreness"), custom()],
      POST: [metricItem("soreness"), metricItem("rpe")],
    };
    const post = projectMetrics({
      draft,
      form: "POST",
      answers: new Map<string, number>([
        ["soreness", 5],
        ["rpe", 7],
      ]),
    });
    expect(post).toEqual({ rpe: 7 });
    const pre = projectMetrics({
      draft,
      form: "PRE",
      answers: new Map<string, number>([
        ["soreness", 2],
        ["q_abcd1234", 4],
      ]),
    });
    expect(pre).toEqual({ soreness: 2 });
  });
});

describe("parseAnswer", () => {
  it("parses numbers inside the range and rejects outside", () => {
    const item = metricItem("energy");
    expect(parseAnswer(item, "3")).toEqual({ ok: true, value: 3 });
    expect(parseAnswer(item, "9")).toEqual({ ok: false });
    expect(parseAnswer(item, "2.5")).toEqual({ ok: false });
    expect(parseAnswer(item, "")).toEqual({ ok: true, value: null });
  });

  it("parses booleans, options and text", () => {
    expect(parseAnswer(custom({ type: "BOOLEAN" }), "true")).toEqual({
      ok: true,
      value: true,
    });
    const select = custom({
      type: "SINGLE_SELECT",
      options: [{ value: "a", label: "A" }],
    });
    expect(parseAnswer(select, "a")).toEqual({ ok: true, value: "a" });
    expect(parseAnswer(select, "z")).toEqual({ ok: false });
    expect(parseAnswer(custom({ type: "TEXT" }), " hola ")).toEqual({
      ok: true,
      value: "hola",
    });
  });
});

describe("summarizeDraftChanges", () => {
  it("lists added and removed questions", () => {
    const live = presetDraft("long");
    const draft = {
      PRE: [metricItem("recovery"), custom()],
      POST: [metricItem("rpe")],
    };
    const summary = summarizeDraftChanges(live, draft);
    expect(summary.changed).toBe(true);
    expect(summary.added).toEqual(["¿Cómo de motivado estás?"]);
    expect(summary.removed).toHaveLength(4);
  });

  it("reports no change for an identical draft", () => {
    expect(
      summarizeDraftChanges(presetDraft("long"), presetDraft("long")).changed
    ).toBe(false);
  });
});

describe("newCustomQuestionKey", () => {
  it("creates keys that pass validation", () => {
    const key = newCustomQuestionKey();
    expect(
      validateQuestionnaireDraft({
        PRE: [custom({ questionKey: key })],
        POST: [],
      })
    ).toEqual([]);
  });
});
