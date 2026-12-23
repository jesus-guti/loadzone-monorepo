"use client";

import { CheckIcon, CircleNotchIcon } from "@phosphor-icons/react";
import {
  formatTestDelta,
  formatTestValue,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
  parseTestValue,
} from "@repo/database/physical-tests";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { savePhysicalTestResult } from "./actions";

type SaveState =
  | { readonly status: "idle" }
  | { readonly status: "saving" }
  | { readonly status: "saved" }
  | {
      readonly status: "error";
      readonly message: string;
      readonly retryable: boolean;
    };

/** A list of fields. Enter walks the inputs inside the closest one. */
export const TEST_FIELD_LIST = { "data-test-field-list": true } as const;

function focusNextField(input: HTMLInputElement): void {
  const fields = [
    ...(input
      .closest("[data-test-field-list]")
      ?.querySelectorAll<HTMLInputElement>("input[data-test-field]") ?? []),
  ];
  const next = fields[fields.indexOf(input) + 1];
  if (next) {
    next.focus();
  } else {
    input.blur();
  }
}

type TestResultFieldProperties = {
  readonly playerId: string;
  readonly playerName: string;
  readonly kind: PhysicalTestKind;
  readonly date: string;
  readonly savedValue: number | null;
  readonly previousValue: number | null;
  readonly onSaved: (value: number | null) => void;
};

/**
 * Renders two cells of its row's grid: the control, then a full-width status
 * line. Key it by Player, test and date so a draft never crosses them.
 */
export function TestResultField({
  playerId,
  playerName,
  kind,
  date,
  savedValue,
  previousValue,
  onSaved,
}: TestResultFieldProperties): React.JSX.Element {
  const { label, unit } = PHYSICAL_TESTS[kind];
  const statusId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  // Read after an await, where the rendered state is already stale.
  const draftRef = useRef<string | null>(null);
  const inFlight = useRef<{ value: number | null } | null>(null);

  const edit = (next: string | null): void => {
    draftRef.current = next;
    setDraft(next);
  };

  const commit = async (): Promise<void> => {
    const raw = draftRef.current;
    if (raw === null) {
      return;
    }
    const parsed = parseTestValue(kind, raw);
    if (parsed.status === "invalid") {
      setSave({ status: "error", message: parsed.message, retryable: false });
      return;
    }
    const value = parsed.status === "valid" ? parsed.value : null;
    const expected = inFlight.current ? inFlight.current.value : savedValue;
    const failed = save.status === "error" && save.retryable;
    if (value === expected && !failed) {
      if (!inFlight.current) {
        edit(null);
      }
      return;
    }

    const request = { value };
    inFlight.current = request;
    setSave({ status: "saving" });
    let error: string | null = null;
    try {
      const result = await savePhysicalTestResult({
        playerId,
        kind,
        date,
        value,
      });
      error = result.success ? null : result.error;
    } catch {
      error = "No se pudo guardar. Revisa la conexión.";
    }
    if (inFlight.current === request) {
      inFlight.current = null;
    }
    if (error === null) {
      onSaved(value);
    }
    // Something newer has been typed: this answer says nothing about it.
    if (draftRef.current !== raw) {
      return;
    }
    if (error === null) {
      edit(null);
      setSave({ status: "saved" });
    } else {
      setSave({ status: "error", message: error, retryable: true });
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      focusNextField(event.currentTarget);
    } else if (event.key === "Escape") {
      edit(null);
      setSave({ status: "idle" });
    }
  };

  const delta =
    savedValue === null || previousValue === null
      ? null
      : formatTestDelta(kind, savedValue - previousValue);
  const saved = savedValue === null ? "" : formatTestValue(kind, savedValue);

  return (
    <>
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <Input
            aria-describedby={save.status === "error" ? statusId : undefined}
            aria-invalid={save.status === "error" && !save.retryable}
            aria-label={`${label} de ${playerName}`}
            autoComplete="off"
            className="h-11 w-24 text-right text-base tabular-nums md:text-base"
            data-test-field
            enterKeyHint="next"
            inputMode="decimal"
            onBlur={commit}
            onChange={(event) => {
              edit(event.target.value);
              setSave({ status: "idle" });
            }}
            onFocus={(event) => event.target.select()}
            onKeyDown={handleKeyDown}
            // Without this the click that focuses the field drops the selection.
            onMouseUp={(event) => event.preventDefault()}
            type="text"
            value={draft ?? saved}
          />
          <span aria-hidden className="w-6 text-sm text-text-secondary">
            {unit}
          </span>
          <span aria-hidden className="flex size-4 items-center justify-center">
            {save.status === "saving" ? (
              <CircleNotchIcon className="size-4 animate-spin text-text-secondary motion-reduce:animate-none" />
            ) : null}
            {save.status === "saved" ? (
              <CheckIcon className="size-4 text-text-primary" weight="bold" />
            ) : null}
          </span>
        </div>
        {delta ? (
          <span className="pr-12 text-text-secondary text-xs tabular-nums">
            {delta}
          </span>
        ) : null}
      </div>
      <div className="col-span-full flex items-center justify-end gap-2">
        <p
          className="text-danger text-sm"
          id={statusId}
          role="status"
        >
          {save.status === "error" ? save.message : null}
          {save.status === "saved" ? (
            <span className="sr-only">Guardado</span>
          ) : null}
        </p>
        {save.status === "error" && save.retryable ? (
          <Button onClick={commit} size="sm" type="button" variant="outline">
            Reintentar
          </Button>
        ) : null}
      </div>
    </>
  );
}
