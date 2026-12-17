import type { LoadedVersion } from "@repo/database/check-in-questionnaire-store";
import type { PlayerFormTemplate } from "./check-in-types";

/** One form of a Version as the player app renders it; null when that form is empty (not owed). */
export function toPlayerFormTemplate(
  version: LoadedVersion,
  form: "PRE" | "POST"
): PlayerFormTemplate | null {
  const items = version.forms[form];
  if (items.length === 0) {
    return null;
  }
  return {
    id: version.id,
    name: `Cuestionario v${version.number}`,
    form,
    questions: items.map((item) => ({
      id: item.id,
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
    })),
  };
}
