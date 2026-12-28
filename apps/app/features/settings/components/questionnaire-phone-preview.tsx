"use client";

import { CheckInForm } from "@repo/check-in-form/check-in-form";
import { toCheckInQuestion } from "@repo/check-in-form/check-in-types";
import { DEFAULT_AGE_BAND } from "@repo/check-in-form/focus-copy";
import {
  type CheckInFormKey,
  normalizeQuestionnaireDraft,
  type QuestionnaireItemDraft,
  validateQuestionnaireDraft,
} from "@repo/database/check-in-questionnaire";
import { useRef } from "react";

type QuestionnairePhonePreviewProperties = {
  readonly form: CheckInFormKey;
  readonly items: readonly QuestionnaireItemDraft[];
  /** Shown on the phone when there are no items. */
  readonly placeholder: string;
  readonly initialStep?: number;
};

/** Stands in for the texts the staff has not typed yet. */
function withPlaceholders(
  item: QuestionnaireItemDraft
): QuestionnaireItemDraft {
  return {
    ...item,
    label: item.label || "Tu pregunta",
    options:
      item.type === "SINGLE_SELECT"
        ? (item.options ?? []).map((option, index) => ({
            ...option,
            label: option.label || `Opción ${index + 1}`,
          }))
        : item.options,
  };
}

function neverSave(): void {
  // The preview has nowhere to send answers.
}

/**
 * The player's check-in form on a phone, as it would look once published. It
 * can be tapped through and never saves.
 */
export function QuestionnairePhonePreview({
  form,
  items,
  placeholder,
  initialStep = 0,
}: QuestionnairePhonePreviewProperties) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const shown = normalizeQuestionnaireDraft({
    PRE: [...items],
    POST: [],
  }).PRE.map(withPlaceholders);
  // A draft being typed can hold a range the form cannot render.
  const message =
    shown.length === 0
      ? placeholder
      : validateQuestionnaireDraft({ PRE: shown, POST: [] })[0]?.message;
  const questions = shown.map((item) =>
    toCheckInQuestion(item, item.questionKey)
  );

  return (
    <figure
      aria-label="Vista previa en el móvil"
      className="flex flex-col items-center gap-2"
    >
      <div className="h-[597px] w-[304.5px]">
        {/* The transform makes this box the containing block of the form's fixed save bar. */}
        <div className="h-[796px] w-[406px] origin-top-left overflow-hidden rounded-[3rem] border-8 border-bg-quaternary shadow-floating ring-1 ring-text-primary/10 [transform:scale(0.75)]">
          <div className="player-theme h-full overflow-y-auto bg-bg-primary text-text-primary [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {message ? (
              <p className="flex h-full items-center justify-center px-8 text-center text-base text-text-secondary">
                {message}
              </p>
            ) : (
              <div className="px-4 pt-5">
                <CheckInForm
                  ageBand={DEFAULT_AGE_BAND}
                  date=""
                  formAction={neverSave}
                  formRef={formRef}
                  initialStep={initialStep}
                  isPending={false}
                  key={JSON.stringify([initialStep, questions])}
                  onBeforeSubmit={() => false}
                  teamSessionId={null}
                  template={{
                    id: "preview",
                    name: "Vista previa",
                    form,
                    questions,
                  }}
                  token=""
                />
              </div>
            )}
          </div>
        </div>
      </div>
      <figcaption className="text-text-secondary text-xs">
        Puedes probarlo. No se guarda nada.
      </figcaption>
    </figure>
  );
}
