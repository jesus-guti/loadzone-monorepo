"use client";

import { CheckIcon, CircleNotchIcon } from "@phosphor-icons/react";
import {
  formatTestDelta,
  formatTestValue,
  meanAttempt,
  PHYSICAL_TESTS,
  type PhysicalTestKind,
  parseTestValue,
} from "@repo/database/physical-tests";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { cn } from "@repo/design-system/lib/utils";
import {
  type FocusEvent,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from "react";
import { savePhysicalTestResult } from "./actions";
import { sameAttempts } from "./use-saved-attempts";

type SaveState =
  | { readonly status: "idle" }
  | { readonly status: "saving" }
  | { readonly status: "saved" }
  | {
      readonly status: "invalid";
      readonly message: string;
      readonly index: number;
    }
  | { readonly status: "failed"; readonly message: string };

type ParsedDraft =
  | { readonly status: "valid"; readonly attempts: readonly number[] }
  | Extract<SaveState, { status: "invalid" }>;

/** A list of fields. Enter walks down one attempt column of the closest one. */
export const TEST_FIELD_LIST = { "data-test-field-list": true } as const;

/** Three attempts need their own line on a phone; a single one does not. */
export function testRowClass(kind: PhysicalTestKind): string {
  return cn(
    "grid items-center gap-x-3 gap-y-2 py-3",
    PHYSICAL_TESTS[kind].maxAttempts > 1
      ? "@lg:grid-cols-[minmax(0,1fr)_auto]"
      : "grid-cols-[minmax(0,1fr)_auto]"
  );
}

function focusSameAttemptBelow(input: HTMLInputElement): void {
  const column = [
    ...(input
      .closest("[data-test-field-list]")
      ?.querySelectorAll<HTMLInputElement>(
        `input[data-attempt="${input.dataset.attempt}"]:enabled`
      ) ?? []),
  ];
  const next = column[column.indexOf(input) + 1];
  if (next) {
    next.focus();
  } else {
    input.blur();
  }
}

/** Boxes left empty are skipped, so attempts are always stored without gaps. */
function parseDraft(
  kind: PhysicalTestKind,
  draft: readonly string[]
): ParsedDraft {
  const attempts: number[] = [];
  for (const [index, text] of draft.entries()) {
    const parsed = parseTestValue(kind, text);
    if (parsed.status === "invalid") {
      return { status: "invalid", message: parsed.message, index };
    }
    if (parsed.status === "valid") {
      attempts.push(parsed.value);
    }
  }
  return { status: "valid", attempts };
}

type TestResultFieldProperties = {
  readonly playerId: string;
  readonly playerName: string;
  readonly kind: PhysicalTestKind;
  readonly sessionId: string;
  readonly date: string;
  readonly savedAttempts: readonly number[];
  readonly previousValue: number | null;
  readonly onSaved: (attempts: readonly number[]) => void;
};

/**
 * One Player's attempts at one test, saved together each time a box is left.
 * Renders two cells of its row's grid: the boxes, then a full-width status
 * line. Key it by Player, test and date so a draft never crosses them.
 */
export function TestResultField({
  playerId,
  playerName,
  kind,
  sessionId,
  date,
  savedAttempts,
  previousValue,
  onSaved,
}: TestResultFieldProperties): React.JSX.Element {
  const { label, unit, maxAttempts } = PHYSICAL_TESTS[kind];
  const statusId = useId();
  const boxes = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<readonly string[] | null>(null);
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  // Read after an await, where the rendered state is already stale.
  const draftRef = useRef<readonly string[] | null>(null);
  const inFlight = useRef<{ attempts: readonly number[] } | null>(null);

  const texts =
    draft ??
    Array.from({ length: maxAttempts }, (_, index) =>
      index < savedAttempts.length
        ? formatTestValue(kind, savedAttempts[index])
        : ""
    );

  const edit = (next: readonly string[] | null): void => {
    draftRef.current = next;
    setDraft(next);
  };

  const editAttempt = (index: number, text: string): void => {
    const next = [...texts];
    next[index] = text;
    edit(next);
    setSave({ status: "idle" });
  };

  const commit = async (stillInside: boolean): Promise<void> => {
    const typed = draftRef.current;
    if (typed === null) {
      return;
    }
    const parsed = parseDraft(kind, typed);
    if (parsed.status === "invalid") {
      setSave(parsed);
      return;
    }
    const { attempts } = parsed;
    const expected = inFlight.current?.attempts ?? savedAttempts;
    if (sameAttempts(attempts, expected) && save.status !== "failed") {
      // The saved attempts close any gap, so they wait until the row is left.
      if (!(inFlight.current || stillInside)) {
        edit(null);
      }
      return;
    }

    const request = { attempts };
    inFlight.current = request;
    setSave({ status: "saving" });
    let error: string | null = null;
    try {
      const result = await savePhysicalTestResult({
        sessionId,
        date,
        playerId,
        kind,
        attempts: [...attempts],
      });
      error = result.success ? null : result.error;
    } catch (cause) {
      console.error("Could not save physical test result", cause);
      error = "No se pudo guardar. Revisa la conexión.";
    }
    if (inFlight.current === request) {
      inFlight.current = null;
    }
    if (error === null) {
      try {
        onSaved(attempts);
      } catch (cause) {
        console.error("Could not apply saved physical test result", cause);
        error = "No se pudo actualizar el resultado.";
      }
    }
    // Something newer has been typed: this answer says nothing about it.
    if (draftRef.current !== typed) {
      return;
    }
    if (error !== null) {
      setSave({ status: "failed", message: error });
      return;
    }
    if (!boxes.current?.contains(document.activeElement)) {
      edit(null);
    }
    setSave({ status: "saved" });
  };

  const handleBlur = async (
    event: FocusEvent<HTMLInputElement>
  ): Promise<void> => {
    await commit(boxes.current?.contains(event.relatedTarget) ?? false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      focusSameAttemptBelow(event.currentTarget);
    } else if (event.key === "Escape") {
      edit(null);
      setSave({ status: "idle" });
    }
  };

  const mean = meanAttempt(kind, savedAttempts);
  const delta =
    mean === null || previousValue === null
      ? null
      : formatTestDelta(kind, mean - previousValue);
  const message =
    save.status === "invalid" || save.status === "failed" ? save.message : null;
  const describedBy = message ? statusId : undefined;

  return (
    <>
      <div className="flex items-center gap-2" ref={boxes}>
        {texts.map((text, index) => (
          <Input
            aria-describedby={describedBy}
            aria-invalid={save.status === "invalid" && save.index === index}
            aria-label={
              maxAttempts > 1
                ? `${label} de ${playerName}, intento ${index + 1}`
                : `${label} de ${playerName}`
            }
            autoComplete="off"
            className="h-11 w-16 text-right text-base tabular-nums md:text-base"
            data-attempt={index}
            // Attempts fill from the left; the next box opens with this one.
            disabled={
              index > 0 && text.trim() === "" && texts[index - 1].trim() === ""
            }
            enterKeyHint="next"
            inputMode="decimal"
            // biome-ignore lint/suspicious/noArrayIndexKey: an attempt is its position
            key={index}
            onBlur={handleBlur}
            onChange={(event) => editAttempt(index, event.target.value)}
            onFocus={(event) => event.target.select()}
            onKeyDown={handleKeyDown}
            // Without this the click that focuses the field drops the selection.
            onMouseUp={(event) => event.preventDefault()}
            type="text"
            value={text}
          />
        ))}
        {/* Fixed box: a saved row must not grow and push the next one away. */}
        <div
          className={cn(
            "flex h-11 flex-col justify-center text-text-secondary",
            maxAttempts > 1 ? "w-24" : "w-20"
          )}
        >
          <span className="flex items-center gap-1 whitespace-nowrap text-sm tabular-nums">
            {maxAttempts > 1 && mean !== null ? (
              <span className="font-medium text-text-primary">
                <span className="sr-only">Media </span>
                {formatTestValue(kind, mean)} {unit}
              </span>
            ) : (
              <span aria-hidden>{unit}</span>
            )}
            {save.status === "saving" ? (
              <CircleNotchIcon
                aria-hidden
                className="size-4 animate-spin motion-reduce:animate-none"
              />
            ) : null}
            {save.status === "saved" ? (
              <CheckIcon
                aria-hidden
                className="size-4 text-text-primary"
                weight="bold"
              />
            ) : null}
          </span>
          {delta ? (
            <span className="whitespace-nowrap text-xs tabular-nums">
              {delta}
            </span>
          ) : null}
        </div>
      </div>
      {/* Pulled over the row gap, so it takes no height until it has text. */}
      <div className="-mt-2 col-span-full flex items-center justify-end gap-2">
        <output className="text-danger text-sm" id={statusId}>
          {message}
          {save.status === "saved" ? (
            <span className="sr-only">Guardado</span>
          ) : null}
        </output>
        {save.status === "failed" ? (
          <Button
            onClick={() => commit(false)}
            size="sm"
            type="button"
            variant="outline"
          >
            Reintentar
          </Button>
        ) : null}
      </div>
    </>
  );
}
