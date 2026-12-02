"use client";

import { Input } from "@repo/design-system/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/design-system/components/select";
import { useState } from "react";
import {
  FORMATION_LABEL,
  FORMATIONS,
  type Formation,
} from "@/features/minutes/derive";
import {
  updateTeamCategory,
  updateTeamDefaultFormation,
  updateTeamTimezone,
} from "../actions/settings-field-actions";
import { useSettingsAutosave } from "../hooks/use-settings-autosave";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";

type EquipoSettingsFormProps = {
  readonly teamId: string;
  readonly initialCategory: string;
  readonly initialTimezone: string;
  readonly initialDefaultFormation: Formation;
};

export function EquipoSettingsForm({
  teamId,
  initialCategory,
  initialTimezone,
  initialDefaultFormation,
}: EquipoSettingsFormProps) {
  const { saveImmediate, saveDebounced, flushDebounced } = useSettingsAutosave({
    teamId,
    routeKey: "equipo",
  });
  const [category, setCategory] = useState(initialCategory);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [defaultFormation, setDefaultFormation] = useState(
    initialDefaultFormation
  );

  return (
    <div>
      <SettingsSection title="Identidad">
        <SettingsRow htmlFor="settings-category" label="Categoría">
          <Input
            id="settings-category"
            value={category}
            onChange={(event) => {
              const next = event.target.value;
              setCategory(next);
              saveDebounced("category", () => updateTeamCategory(next));
            }}
            onBlur={() => {
              flushDebounced("category", () => updateTeamCategory(category));
            }}
            placeholder="Ej: Juvenil, Senior, Cadete"
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Alineación">
        <SettingsRow
          description="Con el que empieza cada partido. Puedes cambiarlo en el partido."
          htmlFor="settings-default-formation"
          label="Sistema de juego"
        >
          <Select
            items={FORMATIONS.map((item) => ({
              value: item,
              label: FORMATION_LABEL[item],
            }))}
            onValueChange={(next) => {
              const formation = FORMATIONS.find((item) => item === next);
              if (formation) {
                setDefaultFormation(formation);
                saveImmediate(() => updateTeamDefaultFormation(formation));
              }
            }}
            value={defaultFormation}
          >
            <SelectTrigger className="w-full" id="settings-default-formation">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FORMATIONS.map((item) => (
                <SelectItem key={item} value={item}>
                  {FORMATION_LABEL[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Zona horaria">
        <SettingsRow htmlFor="settings-timezone" label="Zona horaria">
          <Input
            id="settings-timezone"
            value={timezone}
            onChange={(event) => {
              const next = event.target.value;
              setTimezone(next);
              saveDebounced("timezone", () => updateTeamTimezone(next));
            }}
            onBlur={() => {
              flushDebounced("timezone", () => updateTeamTimezone(timezone));
            }}
            placeholder="Europe/Madrid"
            required
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
