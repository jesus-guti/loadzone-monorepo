"use client";

import {
  PHYSICAL_TEST_KINDS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { toast } from "@repo/design-system/components/sonner";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { TestChip } from "@/features/physical-tests/test-chip";
import { createSession } from "../actions/session-actions";
import type { QuickSessionType } from "../quick-session";
import {
  defaultDurationMinutes,
  isSessionMinutes,
  SESSION_MINUTES_ERROR,
  SESSION_MINUTES_MAX,
  SESSION_MINUTES_MIN,
} from "../session-duration";
import { FieldLabel } from "./form-section";
import { MinutesStepper } from "./minutes-stepper";
import { SheetActionBar } from "./sheet-action-bar";

type SessionFormProps = {
  /** Local date as YYYY-MM-DD. */
  readonly date: string;
  /** Local time as HH:mm. */
  readonly defaultTime: string;
  readonly defaultTests?: readonly PhysicalTestKind[];
};

const SESSION_TYPES: ReadonlyArray<{
  value: QuickSessionType;
  label: string;
}> = [
  { value: "TRAINING", label: "Entrenamiento" },
  { value: "MATCH", label: "Partido" },
];

export function SessionForm({
  date,
  defaultTime,
  defaultTests = [],
}: SessionFormProps) {
  const router = useRouter();
  const [state, action, isPending] = useActionState(createSession, {
    success: false,
  });
  const [type, setType] = useState<QuickSessionType>("TRAINING");
  const [time, setTime] = useState(defaultTime);
  const [tests, setTests] = useState(defaultTests);
  const [planned, setPlanned] = useState<number | null>(
    defaultDurationMinutes("TRAINING")
  );
  const plannedInvalid = type === "TRAINING" && !isSessionMinutes(planned);

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
    if (state.success && state.href) {
      router.push(state.href);
    }
  }, [state, router]);

  return (
    <form action={action} className="flex flex-1 flex-col gap-4 pt-3">
      <input name="type" type="hidden" value={type} />
      <input name="startsAt" type="hidden" value={`${date}T${time}`} />

      <h2 className="font-semibold text-base text-text-primary">
        Nueva sesión
      </h2>

      <div className="space-y-2">
        <FieldLabel htmlFor="session-type">Tipo</FieldLabel>
        <div className="grid grid-cols-2 gap-2" id="session-type">
          {SESSION_TYPES.map((option) => (
            <Button
              aria-pressed={type === option.value}
              className="h-9 md:h-8"
              key={option.value}
              onClick={() => setType(option.value)}
              type="button"
              variant={type === option.value ? "default" : "outline"}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {type === "MATCH" ? (
        <div className="space-y-2">
          <FieldLabel htmlFor="session-opponent">Rival</FieldLabel>
          <Input
            autoComplete="off"
            className="h-9 md:h-8"
            id="session-opponent"
            maxLength={80}
            name="opponent"
            placeholder="Nombre del rival"
          />
        </div>
      ) : null}

      <div className="space-y-2">
        <FieldLabel htmlFor="session-time">Hora</FieldLabel>
        <Input
          className="h-9 md:h-8"
          id="session-time"
          onChange={(event) => setTime(event.target.value)}
          required
          type="time"
          value={time}
        />
      </div>

      {type === "TRAINING" ? (
        <div className="space-y-2">
          <input name="plannedMinutes" type="hidden" value={planned ?? ""} />
          <p className="font-semibold text-[11px] text-text-tertiary uppercase tracking-[0.14em]">
            Minutos previstos
          </p>
          <MinutesStepper
            invalid={plannedInvalid}
            label="Minutos previstos"
            max={SESSION_MINUTES_MAX}
            min={SESSION_MINUTES_MIN}
            onChange={setPlanned}
            placeholder={defaultDurationMinutes("TRAINING")}
            size="large"
            value={planned}
          />
          {plannedInvalid ? (
            <p className="text-danger text-xs">{SESSION_MINUTES_ERROR}</p>
          ) : null}
        </div>
      ) : null}

      {type === "TRAINING" ? (
        <fieldset className="space-y-2">
          <legend className="font-semibold text-[11px] text-text-tertiary uppercase tracking-[0.14em]">
            Tests (opcional)
          </legend>
          <div className="flex flex-wrap gap-2">
            {PHYSICAL_TEST_KINDS.map((kind) => {
              const selected = tests.includes(kind);
              return (
                <TestChip
                  key={kind}
                  kind={kind}
                  onClick={() =>
                    setTests(
                      selected
                        ? tests.filter((test) => test !== kind)
                        : [...tests, kind]
                    )
                  }
                  selected={selected}
                />
              );
            })}
          </div>
          {tests.map((kind) => (
            <input key={kind} name="physicalTests" type="hidden" value={kind} />
          ))}
        </fieldset>
      ) : null}

      <SheetActionBar>
        <Button
          className="h-9 @2xl:w-auto w-full @2xl:min-w-48"
          disabled={isPending || time === "" || plannedInvalid}
          type="submit"
        >
          {isPending ? "Creando..." : "Crear sesión"}
        </Button>
      </SheetActionBar>
    </form>
  );
}
