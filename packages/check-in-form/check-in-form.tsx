"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/CheckCircle";
import { Button } from "@repo/design-system/components/button";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  answerFieldName,
  type CheckInAnswerValue,
  type PlayerFormTemplate,
} from "./check-in-types";
import { createFocusAdvanceScheduler } from "./focus-advance";
import {
  type AgeBand,
  FOCUS_COPY,
  resolveQuestionLabel,
  shouldShowAssistedPresence,
} from "./focus-copy";
import { FocusProgress } from "./focus-progress";
import { nextFocusStepIndex } from "./focus-step";
import { FocusStepList } from "./focus-step-list";
import { QuestionCard, type QuestionState } from "./question-card";
import { answerSummary, QuestionInput } from "./question-input";

/** Fixed save chrome shell (padding via FIXED_SAVE_CTA_INNER_STYLE). */
const FIXED_SAVE_CTA_INNER_CLASS =
  "pointer-events-auto mx-auto max-w-md bg-linear-to-t from-bg-primary via-bg-primary to-transparent px-4 pt-6";

const FIXED_SAVE_CTA_INNER_STYLE = {
  paddingBottom: "max(1rem, env(safe-area-inset-bottom, 0px))",
} as const;

/** Extra form scroll padding so the last question clears the fixed CTA. */
const FOCUS_FORM_SCROLL_PADDING_STYLE = {
  paddingBottom: "calc(7rem + env(safe-area-inset-bottom, 0px))",
} as const;

export type CheckInValues = Readonly<Record<string, CheckInAnswerValue | null>>;

type CheckInFormProperties = {
  readonly token: string;
  readonly date: string;
  readonly teamSessionId: string | null;
  readonly ageBand: AgeBand;
  readonly template: PlayerFormTemplate;
  readonly formAction: (formData: FormData) => void;
  readonly isPending: boolean;
  /** Ref the wrapper uses to submit after a confirm dialog. */
  readonly formRef: React.RefObject<HTMLFormElement | null>;
  /** Return false to stop the submit (e.g. to show a confirm dialog first). */
  readonly onBeforeSubmit?: (values: CheckInValues) => boolean;
  readonly onValuesChange?: (values: CheckInValues) => void;
  readonly footerBadge?: (values: CheckInValues) => ReactNode;
  /** Question shown first; read on mount only. */
  readonly initialStep?: number;
};

function renderSubmitLabel({
  isPending,
  isValid,
  remaining,
}: {
  isPending: boolean;
  isValid: boolean;
  remaining: number;
}): ReactNode {
  if (isPending) {
    return FOCUS_COPY.saving;
  }
  if (isValid) {
    return FOCUS_COPY.save;
  }
  return (
    <span className="flex items-center gap-2">
      <CheckCircleIcon className="h-5 w-5 opacity-60" weight="fill" />
      {remaining === 1
        ? FOCUS_COPY.remainingOne
        : FOCUS_COPY.remainingMany(remaining)}
    </span>
  );
}

function QuestionAccessory({
  helpText,
  onSkip,
}: {
  readonly helpText: string | null;
  readonly onSkip: (() => void) | null;
}) {
  if (!(helpText || onSkip)) {
    return null;
  }
  return (
    <span className="flex flex-col items-center gap-2">
      {helpText ? (
        <span className="text-sm text-text-secondary">{helpText}</span>
      ) : null}
      {onSkip ? (
        <button
          className="font-medium text-sm text-text-tertiary underline underline-offset-4"
          onClick={onSkip}
          type="button"
        >
          Opcional · saltar
        </button>
      ) : null}
    </span>
  );
}

function serialize(value: CheckInAnswerValue | null): string {
  if (value === null) {
    return "";
  }
  return String(value);
}

/**
 * One form of a Questionnaire Version, one question at a time. WellnessMetrics
 * keep their product widgets; Custom Questions use the generic inputs.
 */
export function CheckInForm({
  token,
  date,
  teamSessionId,
  ageBand,
  template,
  formAction,
  isPending,
  formRef,
  onBeforeSubmit,
  onValuesChange,
  footerBadge,
  initialStep = 0,
}: CheckInFormProperties) {
  const questions = template.questions;
  const [values, setValues] = useState<CheckInValues>({});
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [currentStep, setCurrentStep] = useState(initialStep);
  // Fresh instance on each mount — Strict Mode disposes on cleanup.
  const advanceSchedulerRef = useRef(createFocusAdvanceScheduler());

  useEffect(() => {
    const scheduler = createFocusAdvanceScheduler();
    advanceSchedulerRef.current = scheduler;
    return (): void => {
      scheduler.dispose();
    };
  }, []);

  useEffect(() => {
    onValuesChange?.(values);
  }, [values, onValuesChange]);

  const steps = useMemo(
    () =>
      questions.map((question) => {
        const value = values[question.key] ?? null;
        return {
          key: question.key,
          hasValue:
            value !== null || (!question.required && skipped.has(question.key)),
        };
      }),
    [questions, values, skipped]
  );

  const answeredCount = steps.filter((step) => step.hasValue).length;
  const totalSteps = steps.length;
  const missingRequired = questions.filter(
    (question) => question.required && (values[question.key] ?? null) === null
  ).length;
  const isValid = totalSteps > 0 && missingRequired === 0;
  const allAnswered = answeredCount === totalSteps;

  function stateFor(index: number): QuestionState {
    if (index === currentStep) {
      return "active";
    }
    if (steps[index]?.hasValue) {
      return "completed";
    }
    return "upcoming";
  }

  function advanceFrom(index: number) {
    const hasValues = steps.map((step, stepIndex) =>
      stepIndex === index ? true : step.hasValue
    );
    setCurrentStep(nextFocusStepIndex(hasValues, index));
  }

  const advanceFromRef = useRef(advanceFrom);
  advanceFromRef.current = advanceFrom;

  function setValue(key: string, value: CheckInAnswerValue | null) {
    setValues((previous) => ({ ...previous, [key]: value }));
  }

  function markSkipped(key: string) {
    setSkipped((previous) => new Set(previous).add(key));
  }

  function handleAnswer(
    index: number,
    key: string,
    value: CheckInAnswerValue | null
  ) {
    setValue(key, value);
    advanceSchedulerRef.current.schedule(() => {
      advanceFromRef.current(index);
    });
  }

  function handleCommit(index: number, key: string) {
    if ((values[key] ?? null) === null) {
      markSkipped(key);
    }
    advanceFrom(index);
  }

  function handleEdit(index: number) {
    advanceSchedulerRef.current.cancel();
    setCurrentStep(index);
  }

  function handleSubmit() {
    if (onBeforeSubmit && !onBeforeSubmit(values)) {
      return;
    }
    formRef.current?.requestSubmit();
  }

  const progressCurrent = allAnswered
    ? Math.max(totalSteps - 1, 0)
    : Math.min(currentStep, Math.max(totalSteps - 1, 0));
  const progressLabel = FOCUS_COPY.stepOf(
    allAnswered ? totalSteps : progressCurrent + 1,
    totalSteps
  );

  return (
    <>
      <form
        action={formAction}
        ref={formRef}
        style={FOCUS_FORM_SCROLL_PADDING_STYLE}
      >
        <input name="token" type="hidden" value={token} />
        <input name="date" type="hidden" value={date} />
        <input name="versionId" type="hidden" value={template.id} />
        <input name="form" type="hidden" value={template.form} />
        <input name="teamSessionId" type="hidden" value={teamSessionId ?? ""} />
        {questions.map((question) => (
          <input
            key={question.key}
            name={answerFieldName(question.key)}
            type="hidden"
            value={serialize(values[question.key] ?? null)}
          />
        ))}

        <div className="space-y-4">
          {shouldShowAssistedPresence(ageBand) ? (
            <p className="text-sm text-text-secondary">
              {FOCUS_COPY.assistedPresence}
            </p>
          ) : null}

          {totalSteps > 0 ? (
            <FocusProgress
              current={progressCurrent}
              label={progressLabel}
              total={totalSteps}
            />
          ) : null}

          <FocusStepList
            items={questions.map((question, index) => {
              const questionState = stateFor(index);
              const value = values[question.key] ?? null;
              const label = resolveQuestionLabel(
                question.mappingKey,
                ageBand,
                question.label
              );
              return {
                key: question.key,
                state: questionState,
                render: (order: number) => (
                  <QuestionCard
                    accessory={
                      <QuestionAccessory
                        helpText={question.helpText}
                        onSkip={
                          question.required
                            ? null
                            : () => handleCommit(index, question.key)
                        }
                      />
                    }
                    index={index}
                    key={question.key}
                    label={label}
                    onEdit={() => handleEdit(index)}
                    state={questionState}
                    style={{ order }}
                    summary={answerSummary(question, value)}
                  >
                    <QuestionInput
                      onAnswer={(next) =>
                        handleAnswer(index, question.key, next)
                      }
                      onChange={(next) => setValue(question.key, next)}
                      onCommit={() => handleCommit(index, question.key)}
                      question={question}
                      value={value}
                    />
                  </QuestionCard>
                ),
              };
            })}
          />
        </div>
      </form>

      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30"
        data-fixed-save-cta
      >
        <div
          className={FIXED_SAVE_CTA_INNER_CLASS}
          style={FIXED_SAVE_CTA_INNER_STYLE}
        >
          <div className="flex items-center justify-between pb-2 font-medium text-text-secondary text-xs">
            <span>
              {answeredCount} / {totalSteps}
            </span>
            {footerBadge?.(values)}
          </div>
          <Button
            className="h-14 min-h-12 w-full rounded-full font-semibold text-base"
            disabled={!isValid || isPending}
            onClick={handleSubmit}
            size="lg"
            type="button"
          >
            {renderSubmitLabel({
              isPending,
              isValid,
              remaining: missingRequired,
            })}
          </Button>
        </div>
      </div>
    </>
  );
}
