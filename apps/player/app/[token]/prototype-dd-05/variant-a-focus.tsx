"use client";

import { Button } from "@repo/design-system/components/button";
import type { JSX } from "react";
import type { AgeBand } from "./constants";
import { DEMO_STREAK, STUB_QUESTIONS } from "./constants";
import { COPY, optionLabel, questionPrompt } from "./copy";
import {
  AnswerGrid,
  BandCaption,
  CalmStreakChip,
  FootballTeaser,
  ProgressDots,
  PrototypeMark,
} from "./shared";

type VariantAProperties = {
  readonly band: AgeBand;
  readonly step: number;
  readonly answers: Record<string, number>;
  readonly completed: boolean;
  readonly simulateMiss: boolean;
  readonly careTriggered: boolean;
  readonly onAnswer: (questionId: string, value: number) => void;
  readonly onRestart: () => void;
};

export function VariantAFocus({
  band,
  step,
  answers: _answers,
  completed,
  simulateMiss,
  careTriggered,
  onAnswer,
  onRestart,
}: VariantAProperties): JSX.Element {
  const question = STUB_QUESTIONS[step];
  const total = STUB_QUESTIONS.length;

  if (completed) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col gap-6 px-5 pt-8 pb-36">
        <PrototypeMark />
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className="font-semibold text-3xl text-text-primary tracking-tight">
            {COPY.completionTitle[band]}
          </p>
          <p className="max-w-xs text-base text-text-secondary">
            {COPY.completionBody[band]}
          </p>
          <CalmStreakChip days={DEMO_STREAK} simulateMiss={simulateMiss} />
          {careTriggered && band !== "independent" && COPY.careSilentNote ? (
            <p className="rounded-2xl bg-bg-tertiary px-4 py-3 text-sm text-text-secondary">
              {COPY.careSilentNote}
            </p>
          ) : null}
          <FootballTeaser />
        </div>
        <Button
          className="min-h-12 w-full rounded-2xl"
          onClick={onRestart}
          size="lg"
          type="button"
        >
          {COPY.restart}
        </Button>
      </div>
    );
  }

  if (!question) { return <div />; }

  const options = question.options.map((option) => ({
    value: option.value,
    label: optionLabel(option, band),
    emoji: option.emoji,
  }));

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pt-6 pb-36">
      <PrototypeMark />

      {band === "assisted" && COPY.assistedPresence ? (
        <p className="mt-4 text-sm text-text-secondary">
          {COPY.assistedPresence}
        </p>
      ) : null}

      {band === "independent" && COPY.independentFootnote ? (
        <p className="mt-4 text-text-tertiary text-xs">
          {COPY.independentFootnote}
        </p>
      ) : null}

      <div className="mt-6">
        <BandCaption band={band} />
      </div>

      <div className="mt-8 flex flex-1 flex-col">
        <ProgressDots current={step} total={total} />
        <p className="mt-3 text-center font-medium text-text-tertiary text-xs uppercase tracking-wide">
          {COPY.stepOf(step + 1, total)}
        </p>

        <h1 className="mt-10 text-center font-semibold text-2xl text-text-primary leading-tight tracking-tight">
          {questionPrompt(question.key, band)}
        </h1>

        <div className="mt-8 flex-1">
          <AnswerGrid
            large
            onSelect={(value) => onAnswer(question.id, value)}
            options={options}
          />
        </div>
      </div>
    </div>
  );
}
