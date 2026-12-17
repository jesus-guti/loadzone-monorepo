"use client";

import { WELLNESS_LIMIT_PLACEHOLDERS } from "@repo/database/wellness-limits";
import { Input } from "@repo/design-system/components/input";
import { type ComponentProps, useState } from "react";
import {
  updateTeamReminderMinutes,
  updateTeamWellnessLimit,
} from "../actions/settings-field-actions";
import { useSettingsAutosave } from "../hooks/use-settings-autosave";
import { QuestionnaireBuilder } from "./questionnaire-builder";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";

type WellnessSettingsFormProps = {
  readonly teamId: string;
  readonly questionnaire: ComponentProps<typeof QuestionnaireBuilder>;
  readonly preSessionReminderMinutes: number;
  readonly postSessionReminderMinutes: number;
  readonly wellnessLimits: {
    soreness: number | null;
    recovery: number | null;
    energy: number | null;
    sleepHours: number | null;
    sleepQuality: number | null;
  };
};

function toInputValue(value: number | null): string {
  return value === null ? "" : String(value);
}

export function WellnessSettingsForm({
  teamId,
  questionnaire,
  preSessionReminderMinutes,
  postSessionReminderMinutes,
  wellnessLimits,
}: WellnessSettingsFormProps) {
  const { saveDebounced, flushDebounced } = useSettingsAutosave({
    teamId,
    routeKey: "wellness",
  });

  const [preMinutes, setPreMinutes] = useState(
    String(preSessionReminderMinutes)
  );
  const [postMinutes, setPostMinutes] = useState(
    String(postSessionReminderMinutes)
  );
  const [soreness, setSoreness] = useState(
    toInputValue(wellnessLimits.soreness)
  );
  const [recovery, setRecovery] = useState(
    toInputValue(wellnessLimits.recovery)
  );
  const [energy, setEnergy] = useState(toInputValue(wellnessLimits.energy));
  const [sleepHours, setSleepHours] = useState(
    toInputValue(wellnessLimits.sleepHours)
  );
  const [sleepQuality, setSleepQuality] = useState(
    toInputValue(wellnessLimits.sleepQuality)
  );

  return (
    <div>
      <SettingsSection
        description="Preguntas que responden los jugadores antes y después de cada sesión. Cada publicación crea una versión nueva; los datos ya enviados no cambian."
        id="formularios"
        title="Cuestionario de check-in"
      >
        {/* Legacy alias for deep links during migrate */}
        <div className="sr-only" id="wellness-forms" />
        <QuestionnaireBuilder {...questionnaire} />
      </SettingsSection>

      <SettingsSection
        description="Vacío = desactivado. La alerta de cuidado (Guardian) solo aplica a agujetas; el resto son alertas solo staff. La carga / ACWR no se configura aquí."
        title="Umbrales de alertas"
      >
        <SettingsRow htmlFor="settings-soreness" label="Agujetas">
          <Input
            id="settings-soreness"
            max={5}
            min={1}
            onBlur={() => {
              flushDebounced("soreness", () =>
                updateTeamWellnessLimit({ metric: "soreness", value: soreness })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setSoreness(next);
              saveDebounced("soreness", () =>
                updateTeamWellnessLimit({ metric: "soreness", value: next })
              );
            }}
            placeholder={`Ej: ${WELLNESS_LIMIT_PLACEHOLDERS.soreness}`}
            step={1}
            type="number"
            value={soreness}
          />
        </SettingsRow>
        <SettingsRow htmlFor="settings-recovery" label="Recuperación">
          <Input
            id="settings-recovery"
            max={10}
            min={0}
            onBlur={() => {
              flushDebounced("recovery", () =>
                updateTeamWellnessLimit({ metric: "recovery", value: recovery })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setRecovery(next);
              saveDebounced("recovery", () =>
                updateTeamWellnessLimit({ metric: "recovery", value: next })
              );
            }}
            placeholder={`Ej: ${WELLNESS_LIMIT_PLACEHOLDERS.recovery}`}
            step={1}
            type="number"
            value={recovery}
          />
        </SettingsRow>
        <SettingsRow htmlFor="settings-energy" label="Energía">
          <Input
            id="settings-energy"
            max={5}
            min={1}
            onBlur={() => {
              flushDebounced("energy", () =>
                updateTeamWellnessLimit({ metric: "energy", value: energy })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setEnergy(next);
              saveDebounced("energy", () =>
                updateTeamWellnessLimit({ metric: "energy", value: next })
              );
            }}
            placeholder={`Ej: ${WELLNESS_LIMIT_PLACEHOLDERS.energy}`}
            step={1}
            type="number"
            value={energy}
          />
        </SettingsRow>
        <SettingsRow htmlFor="settings-sleep-hours" label="Horas de sueño">
          <Input
            id="settings-sleep-hours"
            max={24}
            min={0}
            onBlur={() => {
              flushDebounced("sleepHours", () =>
                updateTeamWellnessLimit({
                  metric: "sleepHours",
                  value: sleepHours,
                })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setSleepHours(next);
              saveDebounced("sleepHours", () =>
                updateTeamWellnessLimit({ metric: "sleepHours", value: next })
              );
            }}
            placeholder={`Ej: ${WELLNESS_LIMIT_PLACEHOLDERS.sleepHours}`}
            step={1}
            type="number"
            value={sleepHours}
          />
        </SettingsRow>
        <SettingsRow htmlFor="settings-sleep-quality" label="Calidad del sueño">
          <Input
            id="settings-sleep-quality"
            max={5}
            min={1}
            onBlur={() => {
              flushDebounced("sleepQuality", () =>
                updateTeamWellnessLimit({
                  metric: "sleepQuality",
                  value: sleepQuality,
                })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setSleepQuality(next);
              saveDebounced("sleepQuality", () =>
                updateTeamWellnessLimit({ metric: "sleepQuality", value: next })
              );
            }}
            placeholder={`Ej: ${WELLNESS_LIMIT_PLACEHOLDERS.sleepQuality}`}
            step={1}
            type="number"
            value={sleepQuality}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Recordatorios">
        <SettingsRow
          htmlFor="settings-pre-reminder"
          label="Recordatorio pre-sesión (min)"
        >
          <Input
            id="settings-pre-reminder"
            max={1440}
            min={0}
            onBlur={() => {
              const parsed = Number(preMinutes);
              if (!Number.isFinite(parsed)) {
                return;
              }
              flushDebounced("preMinutes", () =>
                updateTeamReminderMinutes({
                  field: "preSessionReminderMinutes",
                  value: parsed,
                })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setPreMinutes(next);
              const parsed = Number(next);
              if (!Number.isFinite(parsed)) {
                return;
              }
              saveDebounced("preMinutes", () =>
                updateTeamReminderMinutes({
                  field: "preSessionReminderMinutes",
                  value: parsed,
                })
              );
            }}
            type="number"
            value={preMinutes}
          />
        </SettingsRow>
        <SettingsRow
          htmlFor="settings-post-reminder"
          label="Recordatorio post-sesión (min)"
        >
          <Input
            id="settings-post-reminder"
            max={1440}
            min={0}
            onBlur={() => {
              const parsed = Number(postMinutes);
              if (!Number.isFinite(parsed)) {
                return;
              }
              flushDebounced("postMinutes", () =>
                updateTeamReminderMinutes({
                  field: "postSessionReminderMinutes",
                  value: parsed,
                })
              );
            }}
            onChange={(event) => {
              const next = event.target.value;
              setPostMinutes(next);
              const parsed = Number(next);
              if (!Number.isFinite(parsed)) {
                return;
              }
              saveDebounced("postMinutes", () =>
                updateTeamReminderMinutes({
                  field: "postSessionReminderMinutes",
                  value: parsed,
                })
              );
            }}
            type="number"
            value={postMinutes}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
