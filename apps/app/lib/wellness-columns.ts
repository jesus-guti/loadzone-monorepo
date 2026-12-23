import {
  CHECK_IN_FORMS,
  type CheckInFormKey,
  METRIC_CATALOG,
  type MetricKey,
  presetDraft,
  type QuestionnaireDraft,
  resolveMetricSourceForms,
} from "@repo/database/check-in-questionnaire";

export type WellnessColumn = {
  key: string;
  label: string;
  form: CheckInFormKey;
  metric: MetricKey | null;
  source?: boolean;
};
export type WellnessValue = string | number | boolean | null;

const shortLabels = { sleepHours: "Sueño", sleepQuality: "Calidad" };

export function wellnessColumns(forms: QuestionnaireDraft): WellnessColumn[] {
  const sources = resolveMetricSourceForms(forms);
  return CHECK_IN_FORMS.flatMap((form) =>
    forms[form].map(({ questionKey, metricKey, label }) => {
      const standard = metricKey && METRIC_CATALOG[metricKey];
      let title = label;
      if (standard && standard.label === label) {
        title =
          standard.key === "sleepHours" || standard.key === "sleepQuality"
            ? shortLabels[standard.key]
            : standard.shortLabel;
      }
      return {
        key: `${form}:${questionKey}`,
        label: title,
        form,
        metric: metricKey,
        source: metricKey !== null && sources[metricKey] === form,
      };
    })
  );
}
export const defaultColumns = wellnessColumns(presetDraft("long"));
