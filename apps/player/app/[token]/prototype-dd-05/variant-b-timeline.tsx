"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/CheckCircle";

import { Button } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import type { JSX } from "react";
import type { AgeBand } from "./constants";
import { DEMO_STREAK, STUB_QUESTIONS } from "./constants";
import { COPY, optionLabel, questionPrompt } from "./copy";
import {
  AnswerGrid,
  BandCaption,
  CalmStreakChip,
  PrototypeMark,
} from "./shared";

type VariantBProperties = {
  readonly band: AgeBand;
  readonly step: number;
  readonly answers: Record<string, number>;
  readonly completed: boolean;
  readonly simulateMiss: boolean;
  readonly careTriggered: boolean;
  readonly onAnswer: (questionId: string, value: number) => void;
  readonly onRestart: () => void;
};

export function VariantBTimeline({
  band,
  step,
  answers,
  completed,
  simulateMiss,
  careTriggered,
  onAnswer,
  onRestart,
}: VariantBProperties): JSX.Element {
  const question = STUB_QUESTIONS[step];
  const total = STUB_QUESTIONS.length;
  const showPeek = band !== "assisted";

  if (completed) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col gap-5 px-5 pt-6 pb-36">
        <header className="flex items-start justify-between gap-3">
          <PrototypeMark />
          <CalmStreakChip days={DEMO_STREAK} simulateMiss={simulateMiss} />
        </header>
        <div className="rounded-3xl bg-bg-tertiary/70 px-5 py-8 text-center">
          <p className="font-semibold text-2xl text-text-primary">
            {COPY.completionTitle[band]}
          </p>
          <p className="mt-2 text-sm text-text-secondary">
            {COPY.completionBody[band]}
          </p>
        </div>
        {careTriggered && band !== "independent" && COPY.careSilentNote ? (
          <p className="border-border-secondary border-t pt-3 text-sm text-text-secondary">
            {COPY.careSilentNote}
          </p>
        ) : null}
        <Button
          className="mt-auto min-h-12 w-full rounded-2xl"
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
      <header className="flex items-start justify-between gap-3">
        <PrototypeMark />
        <CalmStreakChip days={DEMO_STREAK} simulateMiss={simulateMiss} />
      </header>

      <div className="mt-4">
        <BandCaption band={band} />
      </div>

      <ol className="mt-6 space-y-0">
        {STUB_QUESTIONS.map((item, index) => {
          const answered = answers[item.id];
          const isActive = index === step;
          const isDone = answered !== undefined;

          if (!(isActive || isDone) && band === "assisted") {
            return null;
          }

          if (!(isActive || isDone || showPeek)) {
            return null;
          }

          if (isDone && !isActive) {
            const selected = item.options.find((o) => o.value === answered);
            const showCare =
              item.careRelevant && careTriggered && band !== "independent";
            return (
              <li
                className="border-border-secondary border-t py-3 first:border-t-0"
                key={item.id}
              >
                <div className="flex items-center gap-3">
                  <CheckCircleIcon
                    className="size-5 shrink-0 text-brand"
                    weight="fill"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-text-secondary">
                      {questionPrompt(item.key, band)}
                    </p>
                    <p className="font-medium text-sm text-text-primary">
                      {selected
                        ? optionLabel(selected, band)
                        : String(answered)}
                    </p>
                  </div>
                </div>
                {showCare && COPY.careSilentNote ? (
                  <p className="mt-2 pl-8 text-text-secondary text-xs">
                    {COPY.careSilentNote}
                  </p>
                ) : null}
              </li>
            );
          }

          if (!isActive && showPeek && !isDone) {
            return (
              <li
                className="border-border-secondary border-t py-3 text-sm text-text-tertiary first:border-t-0"
                key={item.id}
              >
                {questionPrompt(item.key, band)}
              </li>
            );
          }

          return (
            <li
              className={cn(
                "border-border-secondary border-t py-5 first:border-t-0",
                "rounded-3xl bg-bg-tertiary/50 px-4"
              )}
              key={item.id}
            >
              <p className="font-medium text-text-tertiary text-xs uppercase tracking-wide">
                {COPY.stepOf(step + 1, total)}
              </p>
              <h2 className="mt-2 font-semibold text-text-primary text-xl leading-snug">
                {questionPrompt(item.key, band)}
              </h2>
              <div className="mt-4">
                <AnswerGrid
                  onSelect={(value) => onAnswer(item.id, value)}
                  options={options}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
