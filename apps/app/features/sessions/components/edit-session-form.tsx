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
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useState,
} from "react";
import { updateSession } from "../actions/session-actions";
import { FieldLabel, FormSection } from "./form-section";
import { SheetActionBar } from "./sheet-action-bar";

export type EditableSession = {
  id: string;
  title: string;
  description: string;
  type: "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";
  visibility: "TEAM_PRIVATE" | "CLUB_SHARED";
  location: string;
  notes: string;
  startsAt: string;
  endsAt: string;
  preReminderMinutes: number | null;
  postReminderMinutes: number | null;
  isRecurring: boolean;
};

type EditSessionFormProps = {
  readonly locations: readonly string[];
  readonly session: EditableSession;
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

export function EditSessionForm({ session, locations }: EditSessionFormProps) {
  const router = useRouter();
  const formId = useId();
  const [state, action, isPending] = useActionState(updateSession, {
    success: false,
  });
  const [type, setType] = useState<(typeof SESSION_TYPES)[number]["value"]>(
    session.type
  );
  const [visibility, setVisibility] = useState<
    (typeof VISIBILITY_OPTIONS)[number]["value"]
  >(session.visibility);
  const [scope, setScope] = useState<"instance" | "futureAndCurrent">(
    "instance"
  );

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  useEffect(() => {
    if (state.success && state.href) {
      toast.success("Sesión actualizada correctamente");
      router.push(state.href);
    }
  }, [state, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <form
      className="flex flex-1 flex-col gap-5 pt-3"
      id={formId}
      onSubmit={handleSubmit}
    >
      <input name="sessionId" type="hidden" value={session.id} />
      <h2 className="font-semibold text-base text-text-primary">
        Editar sesión
      </h2>

      <FormSection
        description="Información principal de la sesión."
        title="Detalles"
      >
        <div className="space-y-2">
          <FieldLabel htmlFor="title">Título</FieldLabel>
          <Input
            autoFocus
            defaultValue={session.title}
            id="title"
            name="title"
            placeholder="MD-1"
            required
          />
        </div>

        <div className="space-y-2">
          <FieldLabel htmlFor="description">Descripción</FieldLabel>
          <Textarea
            defaultValue={session.description}
            id="description"
            name="description"
            placeholder="Fuerza (tensión)"
            rows={2}
          />
        </div>

        <div className="grid @lg:grid-cols-2 gap-4">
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
            defaultValue={session.location}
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
            defaultValue={session.notes}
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
        <div className="grid @lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <FieldLabel htmlFor="startsAt">Empieza</FieldLabel>
            <Input
              defaultValue={session.startsAt}
              id="startsAt"
              name="startsAt"
              required
              type="datetime-local"
            />
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="endsAt">Termina</FieldLabel>
            <Input
              defaultValue={session.endsAt}
              id="endsAt"
              name="endsAt"
              required
              type="datetime-local"
            />
          </div>
        </div>
      </FormSection>

      <FormSection
        description="Avisos automáticos a los jugadores."
        title="Recordatorios"
      >
        <div className="grid @lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <FieldLabel htmlFor="preReminderMinutes">Pre (min)</FieldLabel>
            <Input
              defaultValue={
                session.preReminderMinutes !== null
                  ? String(session.preReminderMinutes)
                  : ""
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
                session.postReminderMinutes !== null
                  ? String(session.postReminderMinutes)
                  : ""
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

      {session.isRecurring ? (
        <FormSection
          description="Esta sesión forma parte de una serie recurrente."
          title="Opciones de repetición"
        >
          <div className="space-y-4">
            <div className="grid @lg:grid-cols-2 gap-3">
              <label
                className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-4 transition-colors ${
                  scope === "instance"
                    ? "border-brand/30 bg-brand/5"
                    : "border-border-secondary hover:bg-bg-secondary/50"
                } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40`}
              >
                <input
                  checked={scope === "instance"}
                  className="sr-only"
                  name="scope"
                  onChange={() => setScope("instance")}
                  type="radio"
                  value="instance"
                />
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm text-text-primary">
                    Solo esta sesión
                  </span>
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${scope === "instance" ? "border-brand" : "border-border-tertiary"}`}
                  >
                    {scope === "instance" ? (
                      <div className="h-2 w-2 rounded-full bg-brand" />
                    ) : null}
                  </div>
                </div>
                <span className="text-text-secondary text-xs">
                  Los cambios solo afectarán a esta instancia.
                </span>
              </label>

              <label
                className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-4 transition-colors ${
                  scope === "futureAndCurrent"
                    ? "border-brand/30 bg-brand/5"
                    : "border-border-secondary hover:bg-bg-secondary/50"
                } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40`}
              >
                <input
                  checked={scope === "futureAndCurrent"}
                  className="sr-only"
                  name="scope"
                  onChange={() => setScope("futureAndCurrent")}
                  type="radio"
                  value="futureAndCurrent"
                />
                <div className="flex items-center justify-between">
                  <span className="font-medium text-sm text-text-primary">
                    Esta y siguientes
                  </span>
                  <div
                    className={`flex h-4 w-4 items-center justify-center rounded-full border ${scope === "futureAndCurrent" ? "border-brand" : "border-border-tertiary"}`}
                  >
                    {scope === "futureAndCurrent" ? (
                      <div className="h-2 w-2 rounded-full bg-brand" />
                    ) : null}
                  </div>
                </div>
                <span className="text-text-secondary text-xs">
                  Los cambios afectarán a esta sesión y a todas las futuras.
                </span>
              </label>
            </div>
          </div>
        </FormSection>
      ) : null}

      <SheetActionBar>
        <div className="flex gap-2">
          <Button
            className="h-9 @2xl:flex-none flex-1"
            render={<Link href={`/sessions/${session.id}`}>Cancelar</Link>}
            variant="outline"
          />
          <Button
            className="h-9 @2xl:min-w-48 @2xl:flex-none flex-1"
            disabled={isPending}
            type="submit"
          >
            {isPending ? "Guardando..." : "Guardar cambios"}
          </Button>
        </div>
      </SheetActionBar>
    </form>
  );
}
