import { cn } from "@repo/design-system/lib/utils";
import { clampScaleLevel, EmptyScale } from "../metric-scales";
import {
  rpeTrafficTone,
  toneForLowerIsBetter,
  type WellnessTrafficTone,
  wellnessValueClass,
} from "../metric-tones";

type MetricNumberProperties = {
  readonly value: number | null;
  readonly labelled?: boolean;
};

function MetricValue({
  value,
  tone,
  label,
}: {
  readonly value: string | number;
  readonly tone: WellnessTrafficTone;
  readonly label?: string;
}) {
  const className = cn(
    "font-semibold text-sm tabular-nums",
    wellnessValueClass(tone)
  );

  return label ? (
    <div aria-label={label} className={className} role="img">
      {value}
    </div>
  ) : (
    <p className={className}>{value}</p>
  );
}

export function SleepHoursNumber({
  value,
  alertAtOrBelow,
  labelled,
}: MetricNumberProperties & { readonly alertAtOrBelow: number | null }) {
  if (value === null) {
    return <EmptyScale label="Sueño sin datos" />;
  }

  const hours = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return (
    <MetricValue
      label={labelled ? `Sueño ${hours} horas` : ""}
      tone={toneForLowerIsBetter(value, alertAtOrBelow)}
      value={hours}
    />
  );
}

export function RpeNumber({ value, labelled }: MetricNumberProperties) {
  if (value === null) {
    return <EmptyScale label="RPE sin datos" />;
  }

  const level = clampScaleLevel(value, 0, 10);
  return (
    <MetricValue
      label={labelled ? `RPE ${level} de 10` : ""}
      tone={rpeTrafficTone(level)}
      value={level}
    />
  );
}
