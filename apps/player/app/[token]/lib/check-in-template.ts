import {
  type PlayerFormTemplate,
  toCheckInQuestion,
} from "@repo/check-in-form/check-in-types";
import type { LoadedVersion } from "@repo/database/check-in-questionnaire-store";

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
    questions: items.map((item) => toCheckInQuestion(item, item.id)),
  };
}
