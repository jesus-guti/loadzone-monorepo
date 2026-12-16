"use client";

import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { toast } from "@repo/design-system/components/sonner";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createSession } from "../actions/session-actions";
import type { QuickSessionType } from "../quick-session";
import { FieldLabel } from "./form-section";

type SessionFormProps = {
  /** Local date as YYYY-MM-DD. */
  readonly date: string;
  /** Local time as HH:mm. */
  readonly defaultTime: string;
};

const SESSION_TYPES: ReadonlyArray<{
  value: QuickSessionType;
  label: string;
}> = [
  { value: "TRAINING", label: "Entrenamiento" },
  { value: "MATCH", label: "Partido" },
];

export function SessionForm({ date, defaultTime }: SessionFormProps) {
  const router = useRouter();
  const [state, action, isPending] = useActionState(createSession, {
    success: false,
  });
  const [type, setType] = useState<QuickSessionType>("TRAINING");
  const [time, setTime] = useState(defaultTime);

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
    if (state.success && state.href) {
      router.push(state.href);
    }
  }, [state, router]);

  return (
    <form action={action} className="max-w-md space-y-6">
      <input name="type" type="hidden" value={type} />
      <input name="startsAt" type="hidden" value={`${date}T${time}`} />

      <p className="text-sm text-text-secondary">
        {new Intl.DateTimeFormat("es-ES", { dateStyle: "full" }).format(
          new Date(`${date}T00:00:00`)
        )}
      </p>

      <div className="space-y-2">
        <FieldLabel htmlFor="session-type">Tipo</FieldLabel>
        <div className="grid grid-cols-2 gap-2" id="session-type">
          {SESSION_TYPES.map((option) => (
            <Button
              aria-pressed={type === option.value}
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
          id="session-time"
          onChange={(event) => setTime(event.target.value)}
          required
          type="time"
          value={time}
        />
      </div>

      <Button disabled={isPending || time === ""} type="submit">
        {isPending ? "Creando..." : "Crear sesión"}
      </Button>
    </form>
  );
}
