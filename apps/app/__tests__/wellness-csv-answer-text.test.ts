import { describe, expect, it, vi } from "vitest";

vi.mock("@repo/database", () => ({ database: {} }));

const { answerText, versionOptionLabels } = await import(
  "@/features/wellness/lib/load-team-wellness-csv-rows"
);

describe("CSV answer text", () => {
  it("exports single-choice answers by option label", () => {
    const labels = versionOptionLabels({
      id: "v2",
      number: 2,
      publishedAt: new Date(0),
      presetCode: null,
      forms: {
        PRE: [],
        POST: [
          {
            id: "item-1",
            form: "POST",
            questionKey: "q_hardest01",
            metricKey: null,
            type: "SINGLE_SELECT",
            label: "¿Qué parte te ha costado más?",
            helpText: null,
            required: false,
            minValue: null,
            maxValue: null,
            step: null,
            options: [
              { value: "op1", label: "Parte física" },
              { value: "op2", label: "Parte táctica" },
            ],
            presentation: null,
          },
        ],
      },
    } as never);

    expect(answerText("op2", labels.get("item-1"))).toBe("Parte táctica");
  });

  it("keeps other answer kinds readable", () => {
    expect(answerText(true)).toBe("Sí");
    expect(answerText(4)).toBe("4");
    expect(answerText(null)).toBe("");
    expect(answerText("texto libre", new Map())).toBe("texto libre");
  });
});
