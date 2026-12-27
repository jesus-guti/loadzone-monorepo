"use client";

import { Button } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactElement } from "react";
import { stepMinutes } from "../session-duration";

type MinutesStepperProps = {
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  readonly min: number;
  readonly max: number;
  readonly label: string;
  /** Shown while the value is null; stepping from null starts here. */
  readonly placeholder: number;
  readonly size: "large" | "compact";
  readonly disabled?: boolean;
  readonly emphasized?: boolean;
  readonly invalid?: boolean;
};

const NON_DIGITS = /\D/g;

export function MinutesStepper({
  value,
  onChange,
  min,
  max,
  label,
  placeholder,
  size,
  disabled = false,
  emphasized = false,
  invalid = false,
}: MinutesStepperProps): ReactElement {
  const large = size === "large";
  const height = large ? "h-10" : "h-9 md:h-8";

  function stepButton(delta: number): ReactElement {
    const amount = Math.abs(delta);
    const action = delta < 0 ? "Quitar" : "Añadir";
    const unit = amount === 1 ? "minuto" : "minutos";
    return (
      <Button
        aria-label={`${action} ${amount} ${unit}: ${label}`}
        className={cn(
          "rounded-none text-text-secondary text-xs tabular-nums focus-visible:ring-inset",
          height,
          large ? "w-10" : "w-8"
        )}
        disabled={disabled}
        onClick={() =>
          onChange(stepMinutes(value ?? placeholder, delta, { min, max }))
        }
        size="icon"
        type="button"
        variant="ghost"
      >
        {delta < 0 ? "−" : "+"}
        {amount}
      </Button>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex shrink-0 overflow-hidden rounded-lg border",
        invalid ? "border-danger" : "border-border-secondary"
      )}
    >
      {stepButton(-5)}
      {stepButton(-1)}
      <input
        aria-invalid={invalid}
        aria-label={label}
        className={cn(
          "border-border-tertiary border-x bg-bg-primary text-center text-text-primary tabular-nums outline-none placeholder:text-text-tertiary focus-visible:bg-brand/5 disabled:opacity-50",
          height,
          large ? "w-14 font-semibold text-lg" : "w-11 text-base md:text-sm",
          emphasized ? "bg-brand/10 font-semibold text-brand" : null
        )}
        disabled={disabled}
        inputMode="numeric"
        maxLength={3}
        onChange={(event) => {
          const digits = event.target.value.replace(NON_DIGITS, "");
          onChange(digits === "" ? null : Number(digits));
        }}
        onFocus={(event) => event.target.select()}
        pattern="[0-9]*"
        placeholder={String(placeholder)}
        type="text"
        value={value ?? ""}
      />
      {stepButton(1)}
      {stepButton(5)}
    </div>
  );
}
