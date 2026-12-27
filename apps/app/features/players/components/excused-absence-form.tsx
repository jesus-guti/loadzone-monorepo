"use client";

import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { Label } from "@repo/design-system/components/label";
import { toast } from "@repo/design-system/components/sonner";
import { useState, useTransition } from "react";
import { DatePicker } from "@/components/date-picker";
import {
  markExcusedAbsence,
  unmarkExcusedAbsence,
} from "../actions/excuse-absence";

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
  });
}

type ExcusedAbsenceFormProperties = {
  readonly playerId: string;
  readonly excusedDates: readonly string[];
};

function getSubmitLabel(isExcused: boolean, pending: boolean): string {
  if (isExcused) {
    return pending ? "Quitando…" : "Quitar justificación";
  }
  return pending ? "Marcando…" : "Marcar justificada";
}

export function ExcusedAbsenceForm({
  playerId,
  excusedDates,
}: ExcusedAbsenceFormProperties) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(todayIso);
  const [reason, setReason] = useState("");

  const [pending, startTransition] = useTransition();
  const isExcused = excusedDates.includes(date);
  const submitLabel = getSubmitLabel(isExcused, pending);

  function formAction(formData: FormData) {
    startTransition(async () => {
      const save = isExcused ? unmarkExcusedAbsence : markExcusedAbsence;
      const result = await save({ success: false }, formData).catch(
        (): Awaited<ReturnType<typeof save>> => ({ success: false })
      );
      if (!result.success) {
        toast.error(result.error ?? "No se pudo guardar la justificación.");
        return;
      }
      if (!isExcused) {
        setReason((current) => (current === reason ? "" : current));
      }
      toast.success(
        isExcused
          ? "Ausencia justificada eliminada"
          : "Ausencia justificada marcada"
      );
    });
  }

  return (
    <div className="space-y-3">
      <form action={formAction} className="space-y-3">
        <input name="playerId" type="hidden" value={playerId} />
        <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="excuse-date">Fecha</Label>
            <DatePicker
              id="excuse-date"
              name="date"
              onChange={setDate}
              required
              value={date}
            />
          </div>
          {isExcused ? (
            <p className="text-sm text-text-secondary sm:pb-2">
              Esta fecha ya está justificada.
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="excuse-reason">Motivo (opcional)</Label>
              <Input
                id="excuse-reason"
                maxLength={200}
                name="reason"
                onChange={(event) => setReason(event.target.value)}
                placeholder="Viaje, enfermedad…"
                value={reason}
              />
            </div>
          )}
          <Button
            className="min-h-10"
            disabled={pending}
            type="submit"
            variant={isExcused ? "secondary" : "default"}
          >
            {submitLabel}
          </Button>
        </div>
      </form>
      {excusedDates.length > 0 ? (
        <p className="text-sm text-text-secondary">
          Fechas ya justificadas:{" "}
          {excusedDates
            .map((excusedDate) => formatDate(excusedDate))
            .join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
