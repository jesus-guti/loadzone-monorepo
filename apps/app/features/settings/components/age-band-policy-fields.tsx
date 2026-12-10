import type { AgeBandPolicy } from "@repo/database/age-band-policy";
import { Input } from "@repo/design-system/components/input";
import { Label } from "@repo/design-system/components/label";

type AgeBandPolicyFieldsProperties = {
  readonly idPrefix: string;
  readonly policy: AgeBandPolicy;
  readonly showInheritToggle?: boolean;
  readonly inheritChecked?: boolean;
};

function CheckboxRow({
  id,
  name,
  label,
  description,
  defaultChecked,
}: {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly defaultChecked: boolean;
}) {
  return (
    <label
      className="flex cursor-pointer items-start gap-3 border-t border-border-secondary py-3 first:border-t-0"
      htmlFor={id}
    >
      <input
        className="mt-1 size-4 rounded border-border-secondary accent-brand"
        defaultChecked={defaultChecked}
        id={id}
        name={name}
        type="checkbox"
      />
      <span className="space-y-0.5">
        <span className="block text-sm font-medium text-text-primary">
          {label}
        </span>
        <span className="block text-xs text-text-secondary">{description}</span>
      </span>
    </label>
  );
}

export function AgeBandPolicyFields({
  idPrefix,
  policy,
  showInheritToggle = false,
  inheritChecked = false,
}: AgeBandPolicyFieldsProperties) {
  return (
    <div className="space-y-4">
      {showInheritToggle ? (
        <CheckboxRow
          defaultChecked={inheritChecked}
          description="Si está marcado, este equipo hereda la política del club (o los valores seguros por defecto)."
          id={`${idPrefix}-use-club`}
          label="Usar valores del club"
          name="age_useClubDefaults"
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-assisted`}>
            Asistida hasta (edad exclusiva)
          </Label>
          <Input
            defaultValue={String(policy.assistedMaxAgeExclusive)}
            id={`${idPrefix}-assisted`}
            max={100}
            min={0}
            name="age_assistedMaxAgeExclusive"
            required
            type="number"
          />
          <p className="text-xs text-text-secondary">
            Ejemplo: 10 → asistida de 0 a 9 años.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-guided`}>
            Guiada hasta (edad exclusiva)
          </Label>
          <Input
            defaultValue={String(policy.guidedMaxAgeExclusive)}
            id={`${idPrefix}-guided`}
            max={100}
            min={0}
            name="age_guidedMaxAgeExclusive"
            required
            type="number"
          />
          <p className="text-xs text-text-secondary">
            Independiente empieza en este valor.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-majority`}>Mayoría de edad</Label>
          <Input
            defaultValue={String(policy.adultMajorityAge)}
            id={`${idPrefix}-majority`}
            max={100}
            min={0}
            name="age_adultMajorityAge"
            required
            type="number"
          />
          <p className="text-xs text-text-secondary">
            Bajo este umbral, la supervisión independiente opcional puede
            aplicar.
          </p>
        </div>
      </div>

      <div className="border-t border-border-secondary pt-2">
        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-text-secondary">
          Supervisión parental
        </p>
        <CheckboxRow
          defaultChecked={policy.independentYouthSupervisionEnabled}
          description="Activa la capa parental para jugadores independientes por debajo de la mayoría de edad (p. ej. 14–15)."
          id={`${idPrefix}-youth-supervision`}
          label="Supervisión en independiente juvenil"
          name="age_independentYouthSupervisionEnabled"
        />
        <CheckboxRow
          defaultChecked={policy.guardianMissReceiveEnabled}
          description="Cuando la capa parental está activa, el tutor puede recibir avisos de check-in no completado."
          id={`${idPrefix}-miss`}
          label="Tutor recibe avisos de falta"
          name="age_guardianMissReceiveEnabled"
        />
        <CheckboxRow
          defaultChecked={policy.guardianCareAlertReceiveEnabled}
          description="Cuando la capa parental está activa, el tutor puede recibir alertas de cuidado relevantes."
          id={`${idPrefix}-care`}
          label="Tutor recibe alertas de cuidado"
          name="age_guardianCareAlertReceiveEnabled"
        />
      </div>
    </div>
  );
}
