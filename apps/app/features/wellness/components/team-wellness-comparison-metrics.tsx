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

import type { WellnessColumn, WellnessValue } from "@/lib/wellness-columns";
import type { WellnessLimits } from "@/lib/wellness-limits";
import {
  EnergyScale,
  RecoveryScale,
  RpeScale,
  SleepQualityScale,
  SorenessScale,
} from "../metric-scales";

export function WellnessResult({
  column,
  value,
  limits,
  view,
}: {
  readonly column: WellnessColumn;
  readonly value: WellnessValue;
  readonly limits?: WellnessLimits | null;
  readonly view: "card" | "list" | "table";
}) {
  const size = view === "card" ? "md" : "sm";
  const number = typeof value === "number" ? value : null;
  switch (column.metric) {
    case "recovery":
      return (
        <RecoveryScale
          alertAtOrBelow={limits?.recovery ?? null}
          size={size}
          value={number}
        />
      );
    case "energy":
      return (
        <EnergyScale
          alertAtOrBelow={limits?.energy ?? null}
          size={size}
          value={number}
        />
      );
    case "soreness":
      return (
        <SorenessScale
          alertAtOrAbove={limits?.soreness ?? null}
          size={size}
          value={number}
        />
      );
    case "sleepHours":
      return (
        <SleepHoursNumber
          alertAtOrBelow={limits?.sleepHours ?? null}
          labelled={view === "table"}
          value={number}
        />
      );
    case "sleepQuality":
      return <SleepQualityScale size={size} value={number} />;
    case "rpe":
      return view === "card" ? (
        <RpeScale size={size} value={number} />
      ) : (
        <RpeNumber labelled={view === "table"} value={number} />
      );
    case "duration":
      return <span>{number === null ? "—" : `${number} min`}</span>;
    default:
      if (typeof value === "boolean") {
        return <span>{value ? "Sí" : "No"}</span>;
      }
      return (
        <span className="block max-w-xs whitespace-pre-wrap break-words text-sm">
          {value ?? "—"}
        </span>
      );
  }
}
