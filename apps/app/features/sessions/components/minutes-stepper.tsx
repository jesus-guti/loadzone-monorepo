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

  function stepButton(delta: number): ReactElement {
    const amount = Math.abs(delta);
    const fine = amount === 1;
    const width = large && !fine ? "w-14" : "w-11";
    const action = delta < 0 ? "Quitar" : "Añadir";
    const unit = fine ? "minuto" : "minutos";
    return (
      <Button
        aria-label={`${action} ${amount} ${unit}: ${label}`}
        className={cn(
          "shrink-0 tabular-nums",
          large ? "h-14 text-lg" : "h-11 text-sm",
          width
        )}
        disabled={disabled}
        onClick={() =>
          onChange(stepMinutes(value ?? placeholder, delta, { min, max }))
        }
        size="icon"
        type="button"
        variant={fine ? "secondary" : "outline"}
      >
        {delta < 0 ? "−" : "+"}
        {amount}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {stepButton(-5)}
      {stepButton(-1)}
      <input
        aria-invalid={invalid}
        aria-label={label}
        className={cn(
          "rounded-lg border border-border-secondary bg-bg-primary text-center text-text-primary tabular-nums placeholder:text-text-tertiary disabled:opacity-50 aria-invalid:border-danger",
          large ? "h-14 w-24 font-semibold text-4xl" : "h-11 w-14 text-base",
          emphasized ? "border-brand bg-brand/10 font-semibold" : null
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
