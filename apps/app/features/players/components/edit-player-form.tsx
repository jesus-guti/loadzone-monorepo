"use client";

import type { PlayerStatus } from "@repo/database";
import type { PlayingPosition } from "@repo/database/playing-position";
import {
  PLAYING_POSITION_STAFF_LABEL,
  PLAYING_POSITIONS,
} from "@repo/database/playing-position";
import type { PlayerReminderConsentState } from "@repo/database/reminder-consent";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { Label } from "@repo/design-system/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { toast } from "@repo/design-system/components/sonner";
import { useActionState, useEffect } from "react";
import { DatePicker } from "@/components/date-picker";
import { updatePlayer } from "../actions/player-actions";

type EditPlayerFormProperties = {
  readonly player: {
    id: string;
    name: string;
    status: PlayerStatus;
    dateOfBirth: string | null;
    playingPosition: PlayingPosition | null;
    shirtNumber: number | null;
    reminderConsentState: PlayerReminderConsentState;
  };
  readonly hasActiveInjury: boolean;
};

const STATUS_OPTIONS = [
  { value: "AVAILABLE", label: "Disponible" },
  { value: "MODIFIED_TRAINING", label: "Entrenamiento modificado" },
  { value: "INJURED", label: "Lesionado" },
  { value: "ILL", label: "Enfermo" },
  { value: "UNAVAILABLE", label: "No disponible" },
] as const;

const INJURED_STATUS_OPTIONS = [
  { value: "INJURED", label: "Lesionado" },
] as const;

const CONSENT_STATE_LABEL: Record<PlayerReminderConsentState, string> = {
  ELIGIBLE: "Elegible",
  OPTED_IN: "Con suscripción / opt-in",
  OPTED_OUT: "Opt-out del jugador",
  GUARDIAN_BLOCKED: "Revocado (supervisión)",
  ASSISTED_GUARDIAN_GRANTED: "Tutor consintió (asistida)",
};

const PLAYING_POSITION_OPTIONS = [
  { value: "NONE", label: "Sin posición" },
  ...PLAYING_POSITIONS.map((value) => ({
    value,
    label: `${PLAYING_POSITION_STAFF_LABEL[value]} (${value})`,
  })),
];

const REMINDER_CONSENT_ACTION_OPTIONS = [
  { value: "LEAVE", label: "Mantener estado actual" },
  {
    value: "GRANT_ASSISTED",
    label: "Registrar consentimiento del tutor (asistida)",
  },
  {
    value: "REVOKE_SUPERVISION",
    label: "Revocar recordatorios (supervisión) — elimina push",
  },
  {
    value: "CLEAR_TO_ELIGIBLE",
    label: "Volver a elegible (quitar bloqueo / grant)",
  },
] as const;

export function EditPlayerForm({
  player,
  hasActiveInjury,
}: EditPlayerFormProperties) {
  const [state, action, isPending] = useActionState(updatePlayer, {
    success: false,
  });

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  return (
    <form action={action} className="space-y-4">
      <input name="id" type="hidden" value={player.id} />

      <div className="space-y-2">
        <Label htmlFor="name">Nombre</Label>
        <Input
          autoFocus
          defaultValue={player.name}
          id="name"
          name="name"
          placeholder="Ej: Carlos García"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="status">Estado</Label>
        {hasActiveInjury ? (
          <>
            <input name="status" type="hidden" value="INJURED" />
            <Select
              defaultValue="INJURED"
              disabled
              items={INJURED_STATUS_OPTIONS}
            >
              <SelectTrigger id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INJURED">Lesionado</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-text-secondary">
              El estado se deriva de las lesiones activas hoy. Cierra o da de
              alta la lesión para poder cambiarlo.
            </p>
          </>
        ) : (
          <Select
            defaultValue={player.status}
            items={STATUS_OPTIONS}
            name="status"
          >
            <SelectTrigger id="status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="dateOfBirth">Fecha de nacimiento</Label>
        <DatePicker
          defaultValue={player.dateOfBirth ?? ""}
          id="dateOfBirth"
          max={new Date().toISOString().slice(0, 10)}
          name="dateOfBirth"
        />
        <p className="text-xs text-text-secondary">Opcional.</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="playingPosition">Posición de juego</Label>
        <Select
          defaultValue={player.playingPosition ?? "NONE"}
          items={PLAYING_POSITION_OPTIONS}
          name="playingPosition"
        >
          <SelectTrigger className="w-full" id="playingPosition">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLAYING_POSITION_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-text-secondary">
          Opcional. Vacío no muestra línea en el cromo de racha.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="shirtNumber">Dorsal</Label>
        <Input
          defaultValue={player.shirtNumber ?? ""}
          id="shirtNumber"
          inputMode="numeric"
          max={99}
          min={1}
          name="shirtNumber"
          placeholder="Ej: 10"
          type="number"
        />
        <p className="text-xs text-text-secondary">
          Opcional. Vacío no muestra el sello en el cromo de racha.
        </p>
      </div>

      <div className="space-y-2 border-t border-border-secondary pt-4">
        <Label htmlFor="reminderConsentAction">
          Consentimiento de recordatorios
        </Label>
        <p className="text-xs text-text-secondary">
          Estado actual: {CONSENT_STATE_LABEL[player.reminderConsentState]}. La
          suscripción push es solo transporte.
        </p>
        <Select
          defaultValue="LEAVE"
          items={REMINDER_CONSENT_ACTION_OPTIONS}
          name="reminderConsentAction"
        >
          <SelectTrigger className="w-full" id="reminderConsentAction">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REMINDER_CONSENT_ACTION_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button className="w-full" disabled={isPending} type="submit">
        {isPending ? "Guardando..." : "Guardar cambios"}
      </Button>
    </form>
  );
}
