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
  const buttonClass = cn(
    "tabular-nums",
    large ? "size-14 text-lg" : "size-11 text-sm"
  );

  function step(direction: 1 | -1): void {
    onChange(stepMinutes(value ?? placeholder, direction, { min, max }));
  }

  return (
    <div className="flex items-center gap-2">
      <Button
        aria-label={`Quitar 5 minutos: ${label}`}
        className={buttonClass}
        disabled={disabled}
        onClick={() => step(-1)}
        size="icon"
        type="button"
        variant="outline"
      >
        −5
      </Button>
      <input
        aria-invalid={invalid}
        aria-label={label}
        className={cn(
          "rounded-lg border border-border-secondary bg-bg-primary text-center text-text-primary tabular-nums placeholder:text-text-tertiary disabled:opacity-50 aria-invalid:border-danger",
          large ? "h-14 w-28 font-semibold text-4xl" : "h-11 w-16 text-base",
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
      <Button
        aria-label={`Añadir 5 minutos: ${label}`}
        className={buttonClass}
        disabled={disabled}
        onClick={() => step(1)}
        size="icon"
        type="button"
        variant="outline"
      >
        +5
      </Button>
    </div>
  );
}
