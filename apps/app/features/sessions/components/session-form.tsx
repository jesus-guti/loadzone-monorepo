"use client";

import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { toast } from "@repo/design-system/components/sonner";
import { Textarea } from "@repo/design-system/components/textarea";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useState } from "react";
import { createSession } from "../actions/session-actions";
import { FieldLabel, FormSection } from "./form-section";
import { RecurrencePicker } from "./recurrence-picker";

type SessionFormProps = {
  readonly defaultStartsAt: string;
  readonly defaultEndsAt: string;
  readonly preReminderMinutes: number | null;
  readonly postReminderMinutes: number | null;
  readonly locations: readonly string[];
};

const SESSION_TYPES = [
  { value: "TRAINING", label: "Entrenamiento" },
  { value: "MATCH", label: "Partido" },
  { value: "RECOVERY", label: "Recuperación" },
  { value: "OTHER", label: "Otro" },
] as const;

const VISIBILITY_OPTIONS = [
  { value: "TEAM_PRIVATE", label: "Privada del equipo" },
  { value: "CLUB_SHARED", label: "Compartida del club" },
] as const;

export function SessionForm({
  defaultStartsAt,
  defaultEndsAt,
  preReminderMinutes,
  postReminderMinutes,
  locations,
}: SessionFormProps) {
  const router = useRouter();
  const formId = useId();
  const [state, action, isPending] = useActionState(createSession, {
    success: false,
  });
  const [type, setType] =
    useState<(typeof SESSION_TYPES)[number]["value"]>("TRAINING");
  const [visibility, setVisibility] =
    useState<(typeof VISIBILITY_OPTIONS)[number]["value"]>("TEAM_PRIVATE");
  const [startsAt, setStartsAt] = useState(defaultStartsAt);

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  useEffect(() => {
    if (state.success && state.sessionId) {
      router.push(`/sessions/${state.sessionId}`);
    }
  }, [state, router]);

  return (
    <form action={action} className="space-y-6" id={formId}>
      <FormSection
        description="Información principal de la sesión."
        title="Detalles"
      >
        <div className="space-y-2">
          <FieldLabel htmlFor="title">Título</FieldLabel>
          <Input
            autoFocus
            id="title"
            name="title"
            placeholder="Entrenamiento MD-1"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel htmlFor="type">Tipo</FieldLabel>
            <Select
              items={SESSION_TYPES}
              name="type"
              onValueChange={(value) =>
                setType(value as (typeof SESSION_TYPES)[number]["value"])
              }
              value={type}
            >
              <SelectTrigger className="w-full" id="type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SESSION_TYPES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor="visibility">Visibilidad</FieldLabel>
            <Select
              items={VISIBILITY_OPTIONS}
              name="visibility"
              onValueChange={(value) =>
                setVisibility(
                  value as (typeof VISIBILITY_OPTIONS)[number]["value"]
                )
              }
              value={visibility}
            >
              <SelectTrigger className="w-full" id="visibility">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VISIBILITY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <FieldLabel htmlFor="location">Ubicación</FieldLabel>
          <Input
            id="location"
            list="locations-list"
            name="location"
            placeholder="Campo principal, Polideportivo..."
          />
          {locations.length > 0 ? (
            <datalist id="locations-list">
              {locations.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          ) : null}
        </div>

        <div className="space-y-2">
          <FieldLabel htmlFor="notes">Notas</FieldLabel>
          <Textarea
            id="notes"
            name="notes"
            placeholder="Indicaciones generales..."
            rows={3}
          />
        </div>
      </FormSection>

      <FormSection
        description="Cuándo empieza y termina la sesión."
        title="Programación"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel htmlFor="startsAt">Empieza</FieldLabel>
            <Input
              id="startsAt"
              name="startsAt"
              onChange={(event) => setStartsAt(event.target.value)}
              required
              type="datetime-local"
              value={startsAt}
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="endsAt">Termina</FieldLabel>
            <Input
              defaultValue={defaultEndsAt}
              id="endsAt"
              name="endsAt"
              required
              type="datetime-local"
            />
          </div>
        </div>
        <RecurrencePicker startsAt={startsAt} />
      </FormSection>

      <FormSection
        description="Avisos automáticos a los jugadores."
        title="Recordatorios"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <FieldLabel htmlFor="preReminderMinutes">Pre (min)</FieldLabel>
            <Input
              defaultValue={
                preReminderMinutes !== null ? String(preReminderMinutes) : ""
              }
              id="preReminderMinutes"
              max={1440}
              min={0}
              name="preReminderMinutes"
              type="number"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="postReminderMinutes">Post (min)</FieldLabel>
            <Input
              defaultValue={
                postReminderMinutes !== null ? String(postReminderMinutes) : ""
              }
              id="postReminderMinutes"
              max={1440}
              min={0}
              name="postReminderMinutes"
              type="number"
            />
          </div>
        </div>
      </FormSection>

      <div className="flex justify-end">
        <Button disabled={isPending} type="submit">
          {isPending ? "Guardando..." : "Guardar sesión"}
        </Button>
      </div>
    </form>
  );
}
