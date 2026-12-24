"use client";

import { BatteryFullIcon } from "@phosphor-icons/react/BatteryFull";
import { BatteryHighIcon } from "@phosphor-icons/react/BatteryHigh";
import { BatteryLowIcon } from "@phosphor-icons/react/BatteryLow";
import { BatteryMediumIcon } from "@phosphor-icons/react/BatteryMedium";
import { BatteryWarningIcon } from "@phosphor-icons/react/BatteryWarning";
import { HeartIcon } from "@phosphor-icons/react/Heart";
import { LightningIcon } from "@phosphor-icons/react/Lightning";
import { SmileyIcon } from "@phosphor-icons/react/Smiley";
import { SmileyAngryIcon } from "@phosphor-icons/react/SmileyAngry";
import { SmileyMehIcon } from "@phosphor-icons/react/SmileyMeh";
import { SmileySadIcon } from "@phosphor-icons/react/SmileySad";
import { SmileyWinkIcon } from "@phosphor-icons/react/SmileyWink";
import { StarIcon } from "@phosphor-icons/react/Star";
import { usesColorFaces } from "@repo/database/check-in-questionnaire";
import { Button } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactNode } from "react";
import type { CheckInAnswerValue, CheckInQuestion } from "./check-in-types";
import { ChipInput } from "./chip-input";
import { ScaleInput } from "./scale-input";
import { SliderInput } from "./slider-input";

const ENERGY_ICONS: Record<number, ReactNode> = {
  1: <BatteryHighIcon className="h-5 w-5" weight="fill" />,
  2: <BatteryWarningIcon className="h-5 w-5" weight="fill" />,
  3: <BatteryLowIcon className="h-5 w-5" weight="fill" />,
  4: <BatteryMediumIcon className="h-5 w-5" weight="fill" />,
  5: <BatteryFullIcon className="h-5 w-5" weight="fill" />,
};

export const ENERGY_LABELS: Record<number, string> = {
  1: "En reserva",
  2: "Justo",
  3: "Correcto",
  4: "Con chispa",
  5: "A tope",
};

export const SORENESS_LABELS: Record<number, string> = {
  1: "Casi nada",
  2: "Ligeras",
  3: "Notables",
  4: "Fuertes",
  5: "Sobrecarga",
};

const SLEEP_QUALITY_LABELS: Record<number, string> = {
  1: "Muy mal",
  2: "Flojo",
  3: "Regular",
  4: "Bueno",
  5: "Reparador",
};

const BORG_LABELS: Record<number, string> = {
  0: "Nada",
  1: "Muy muy fácil",
  2: "Fácil",
  3: "Moderado",
  4: "Algo duro",
  5: "Duro",
  6: "Más duro",
  7: "Muy duro",
  8: "Muy muy duro",
  9: "Casi máximo",
  10: "Máximo",
};

function recoveryCaption(value: number): string {
  if (value <= 3) {
    return "Muy fundido";
  }
  if (value <= 6) {
    return "A medio gas";
  }
  if (value <= 8) {
    return "Fresco";
  }
  return "Al 100%";
}

function recoveryNumberColor(value: number): string {
  if (value <= 3) {
    return "text-danger";
  }
  if (value <= 6) {
    return "text-premium";
  }
  return "text-brand";
}

function borgColor(value: number): string {
  if (value <= 3) {
    return "text-brand";
  }
  if (value <= 6) {
    return "text-premium";
  }
  return "text-danger";
}

/** Low is bad (energy, sleep quality). */
function highIsGoodColor(value: number): string {
  if (value <= 2) {
    return "bg-danger text-danger-foreground";
  }
  if (value === 3) {
    return "bg-premium text-premium-foreground";
  }
  return "bg-brand text-brand-foreground";
}

/** High is bad (soreness). */
function highIsBadColor(value: number): string {
  if (value <= 2) {
    return "bg-brand text-brand-foreground";
  }
  if (value === 3) {
    return "bg-premium text-premium-foreground";
  }
  return "bg-danger text-danger-foreground";
}

function neutralColor(): string {
  return "bg-brand text-brand-foreground";
}

const SCALE_ICONS: Record<string, (filled: boolean) => ReactNode> = {
  star: (filled) => (
    <StarIcon className="h-5 w-5" weight={filled ? "fill" : "regular"} />
  ),
  heart: (filled) => (
    <HeartIcon className="h-5 w-5" weight={filled ? "fill" : "regular"} />
  ),
  bolt: (filled) => (
    <LightningIcon className="h-5 w-5" weight={filled ? "fill" : "regular"} />
  ),
  smile: (filled) => (
    <SmileyIcon className="h-5 w-5" weight={filled ? "fill" : "regular"} />
  ),
};

/** Low to high. Scales of another length take the nearest step. */
const COLOR_STEPS = [
  { Icon: SmileyAngryIcon, color: "bg-danger text-danger-foreground" },
  {
    Icon: SmileySadIcon,
    color:
      "bg-[color-mix(in_oklab,var(--danger),var(--premium))] text-premium-foreground",
  },
  { Icon: SmileyMehIcon, color: "bg-premium text-premium-foreground" },
  {
    Icon: SmileyIcon,
    color:
      "bg-[color-mix(in_oklab,var(--premium),var(--brand))] text-premium-foreground",
  },
  { Icon: SmileyWinkIcon, color: "bg-brand text-brand-foreground" },
] as const;

function colorStep(value: number, min: number, max: number) {
  const ratio = (value - min) / Math.max(max - min, 1);
  return COLOR_STEPS[Math.round(ratio * (COLOR_STEPS.length - 1))];
}

function scaleValueLabels(
  question: CheckInQuestion
): Record<number, string> | undefined {
  if (!question.options || question.options.length === 0) {
    return;
  }
  const labels: Record<number, string> = {};
  for (const option of question.options) {
    const value = Number(option.value);
    if (Number.isFinite(value) && option.label.trim()) {
      labels[value] = option.label;
    }
  }
  return labels;
}

function letterFor(value: number, min: number): string {
  return String.fromCharCode("A".charCodeAt(0) + (value - min));
}

/** One-line summary shown on a completed question card. */
export function answerSummary(
  question: CheckInQuestion,
  value: CheckInAnswerValue | null
): string | null {
  if (value === null) {
    return question.required ? null : "Sin responder";
  }
  switch (question.mappingKey) {
    case "recovery":
      return `${value}/10`;
    case "energy":
      return `${ENERGY_LABELS[value as number]} · ${value}/5`;
    case "soreness":
      return `${SORENESS_LABELS[value as number]} · ${value}/5`;
    case "sleepHours":
      return `${value} h`;
    case "sleepQuality":
      return `${SLEEP_QUALITY_LABELS[value as number]} · ${value}/5`;
    case "rpe":
      return `${BORG_LABELS[value as number]} · ${value}`;
    case "duration":
      return `${value} min`;
    default:
      break;
  }
  if (question.type === "BOOLEAN") {
    return value ? "Sí" : "No";
  }
  if (question.type === "SINGLE_SELECT") {
    return (
      question.options?.find((option) => option.value === value)?.label ??
      String(value)
    );
  }
  if (question.type === "SCALE") {
    const min = question.minValue ?? 1;
    const max = question.maxValue ?? 5;
    const label = scaleValueLabels(question)?.[value as number];
    const shown =
      question.presentation?.kind === "letters"
        ? letterFor(value as number, min)
        : `${value}/${max}`;
    return label ? `${label} · ${shown}` : shown;
  }
  if (question.type === "TEXT") {
    const text = String(value);
    return text.length > 40 ? `${text.slice(0, 40)}…` : text;
  }
  return String(value);
}

type QuestionInputProperties = {
  readonly question: CheckInQuestion;
  readonly value: CheckInAnswerValue | null;
  /** Discrete pick: the form advances to the next question. */
  readonly onAnswer: (value: CheckInAnswerValue | null) => void;
  /** Continuous change (slider drag, typing): no advance. */
  readonly onChange: (value: CheckInAnswerValue | null) => void;
  /** Continuous input finished: advance. */
  readonly onCommit: () => void;
};

/** Empty or non-numeric input clears the value. */
function parseNumberInput(raw: string): number | null {
  if (raw === "") {
    return null;
  }
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? null : parsed;
}

function OptionButton({
  selected,
  onClick,
  children,
}: {
  readonly selected: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <button
      aria-pressed={selected}
      className={cn(
        "flex min-h-12 w-full items-center justify-center rounded-2xl px-4 py-3 font-semibold text-base transition-all active:scale-[0.98]",
        selected
          ? "bg-brand text-brand-foreground ring-2 ring-brand/40"
          : "bg-bg-primary text-text-primary hover:bg-bg-tertiary"
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function MetricInput({
  question,
  value,
  onAnswer,
  onChange,
  onCommit,
}: QuestionInputProperties): ReactNode {
  const numeric = typeof value === "number" ? value : null;
  const widgetName = `widget:${question.key}`;
  switch (question.mappingKey) {
    case "recovery":
      return (
        <SliderInput
          anchorLabels={["Nada recuperado", "Al 100%"]}
          colorForValue={recoveryNumberColor}
          gradientClassName="from-danger via-premium to-brand"
          labelForValue={recoveryCaption}
          max={question.maxValue ?? 10}
          min={question.minValue ?? 0}
          name={widgetName}
          onChange={onChange}
          onCommit={onCommit}
          value={numeric}
        />
      );
    case "rpe":
      return (
        <SliderInput
          anchorLabels={["Muy suave", "Máximo"]}
          colorForValue={borgColor}
          gradientClassName="from-brand via-premium to-danger"
          labelForValue={(next) => BORG_LABELS[next]}
          max={question.maxValue ?? 10}
          min={question.minValue ?? 0}
          name={widgetName}
          onChange={onChange}
          onCommit={onCommit}
          value={numeric}
        />
      );
    case "energy":
      return (
        <ScaleInput
          anchorLabels={["Sin gasolina", "A tope"]}
          getColor={(n) => highIsGoodColor(n)}
          max={question.maxValue ?? 5}
          min={question.minValue ?? 1}
          name={widgetName}
          onChange={onAnswer}
          renderLabel={(n) => (
            <span className="flex flex-col items-center gap-1">
              {ENERGY_ICONS[n]}
              <span className="text-xs">{n}</span>
            </span>
          )}
          value={numeric}
          valueLabels={ENERGY_LABELS}
        />
      );
    case "soreness":
      return (
        <ScaleInput
          anchorLabels={["Nada", "Sobrecarga"]}
          getColor={(n) => highIsBadColor(n)}
          max={question.maxValue ?? 5}
          min={question.minValue ?? 1}
          name={widgetName}
          onChange={onAnswer}
          renderLabel={(n) => (
            <span className="flex flex-col items-center gap-1">
              <span className="text-lg">{n}</span>
              {n === 5 ? (
                <span className="font-semibold text-[10px] uppercase tracking-wider">
                  Fisio
                </span>
              ) : null}
            </span>
          )}
          value={numeric}
          valueLabels={SORENESS_LABELS}
        />
      );
    case "sleepQuality":
      return (
        <ScaleInput
          anchorLabels={["Muy mal", "Reparador"]}
          getColor={(n) => highIsGoodColor(n)}
          max={question.maxValue ?? 5}
          min={question.minValue ?? 1}
          name={widgetName}
          onChange={onAnswer}
          value={numeric}
          valueLabels={SLEEP_QUALITY_LABELS}
        />
      );
    case "sleepHours":
      return (
        <ChipInput
          max={question.maxValue ?? 24}
          min={question.minValue ?? 0}
          name={widgetName}
          onChange={onAnswer}
          options={[
            { value: 5, label: "5 h" },
            { value: 6, label: "6 h" },
            { value: 7, label: "7 h" },
            { value: 7.5, label: "7.5 h" },
            { value: 8, label: "8 h" },
            { value: 9, label: "9 h" },
          ]}
          step={question.step ?? 0.5}
          value={numeric}
        />
      );
    case "duration":
      return (
        <ChipInput
          max={question.maxValue ?? 300}
          min={question.minValue ?? 0}
          name={widgetName}
          onChange={onAnswer}
          options={[
            { value: 60, label: "60'" },
            { value: 75, label: "75'" },
            { value: 90, label: "90'" },
            { value: 105, label: "105'" },
          ]}
          step={question.step ?? 1}
          value={numeric}
        />
      );
    default:
      return null;
  }
}

function CustomScaleInput({
  question,
  value,
  onAnswer,
}: QuestionInputProperties) {
  const min = question.minValue ?? 1;
  const max = question.maxValue ?? 5;
  const presentation = question.presentation;
  const numeric = typeof value === "number" ? value : null;
  const labels = scaleValueLabels(question);
  if (usesColorFaces(presentation)) {
    return (
      <ScaleInput
        anchorLabels={[labels?.[min] ?? "", labels?.[max] ?? ""]}
        fadeUnanswered={false}
        getColor={(n) => colorStep(n, min, max).color}
        max={max}
        min={min}
        name={`widget:${question.key}`}
        onChange={onAnswer}
        renderLabel={(n) => {
          const { Icon } = colorStep(n, min, max);
          return (
            <span className="flex flex-col items-center gap-1">
              <Icon className="h-6 w-6" weight="fill" />
              <span className="text-xs">{n}</span>
            </span>
          );
        }}
        value={numeric}
        valueLabels={labels}
      />
    );
  }
  let renderLabel: ((n: number) => ReactNode) | undefined;
  if (presentation?.kind === "letters") {
    renderLabel = (n) => letterFor(n, min);
  } else if (presentation?.kind === "icons") {
    const icon = SCALE_ICONS[presentation.icon ?? "star"] ?? SCALE_ICONS.star;
    renderLabel = (n) => (
      <span className="flex flex-col items-center gap-1">
        {icon(numeric !== null && n <= numeric)}
        <span className="text-xs">{n}</span>
      </span>
    );
  }
  const anchors: readonly [string, string] | undefined =
    presentation?.lowLabel || presentation?.highLabel
      ? [presentation.lowLabel ?? "", presentation.highLabel ?? ""]
      : undefined;
  return (
    <ScaleInput
      anchorLabels={anchors}
      getColor={neutralColor}
      max={max}
      min={min}
      name={`widget:${question.key}`}
      onChange={onAnswer}
      renderLabel={renderLabel}
      value={numeric}
      valueLabels={labels}
    />
  );
}

function NumberInput({
  question,
  value,
  onChange,
  onCommit,
}: QuestionInputProperties) {
  return (
    <div className="space-y-3">
      <input
        className="h-14 w-full rounded-2xl bg-bg-primary px-4 text-center font-semibold text-2xl text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-brand/40"
        inputMode="decimal"
        max={question.maxValue ?? undefined}
        min={question.minValue ?? undefined}
        onChange={(event) => {
          onChange(parseNumberInput(event.target.value));
        }}
        placeholder="—"
        step={question.step ?? "any"}
        type="number"
        value={typeof value === "number" ? String(value) : ""}
      />
      <Button
        className="w-full rounded-full"
        disabled={value === null}
        onClick={onCommit}
        type="button"
        variant="secondary"
      >
        Siguiente
      </Button>
    </div>
  );
}

function TextAnswerInput({
  question,
  value,
  onChange,
  onCommit,
}: QuestionInputProperties) {
  return (
    <div className="space-y-3">
      <textarea
        className="min-h-28 w-full rounded-2xl bg-bg-primary p-4 text-base text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-brand/40"
        maxLength={500}
        onChange={(event) =>
          onChange(event.target.value.length > 0 ? event.target.value : null)
        }
        placeholder="Escribe aquí"
        value={typeof value === "string" ? value : ""}
      />
      <Button
        className="w-full rounded-full"
        disabled={question.required ? value === null : false}
        onClick={onCommit}
        type="button"
        variant="secondary"
      >
        {value === null ? "Saltar" : "Siguiente"}
      </Button>
    </div>
  );
}

/** Renders the right input for a check-in question: product widgets for metrics, generic ones for Custom Questions. */
export function QuestionInput(properties: QuestionInputProperties) {
  const { question, value, onAnswer } = properties;
  if (question.mappingKey) {
    const metric = MetricInput(properties);
    if (metric) {
      return metric;
    }
  }
  switch (question.type) {
    case "SCALE":
      return <CustomScaleInput {...properties} />;
    case "NUMBER":
      return <NumberInput {...properties} />;
    case "BOOLEAN":
      return (
        <div className="grid grid-cols-2 gap-2">
          <OptionButton
            onClick={() => onAnswer(true)}
            selected={value === true}
          >
            Sí
          </OptionButton>
          <OptionButton
            onClick={() => onAnswer(false)}
            selected={value === false}
          >
            No
          </OptionButton>
        </div>
      );
    case "SINGLE_SELECT":
      return (
        <div className="grid gap-2">
          {(question.options ?? []).map((option) => (
            <OptionButton
              key={option.value}
              onClick={() => onAnswer(option.value)}
              selected={value === option.value}
            >
              {option.label}
            </OptionButton>
          ))}
        </div>
      );
    default:
      return <TextAnswerInput {...properties} />;
  }
}
