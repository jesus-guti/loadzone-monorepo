import Link from "next/link";
import type { ReactElement } from "react";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessLimits } from "@/lib/wellness-limits";
import {
  EnergyScale,
  RecoveryScale,
  SleepQualityScale,
  SorenessScale,
} from "../metric-scales";
import {
  RpeNumber,
  SleepHoursNumber,
} from "./team-wellness-comparison-metrics";
import { getLatestEntry } from "./team-wellness-workspace.utils";

type MetricCellProperties = {
  readonly label: string;
  readonly children: ReactElement;
};

function MetricCell({ label, children }: MetricCellProperties): ReactElement {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-text-tertiary text-xs">{label}</p>
      {children}
    </div>
  );
}

type TeamWellnessComparisonListProperties = {
  readonly players: TeamWellnessPlayer[];
  readonly wellnessLimits?: WellnessLimits | null;
};

export function TeamWellnessComparisonList({
  players,
  wellnessLimits,
}: TeamWellnessComparisonListProperties) {
  return (
    <ul
      aria-label="Comparativa de bienestar"
      className="border-border-tertiary border-t"
    >
      {players.map((player) => {
        const entry = getLatestEntry(player);

        return (
          <li className="border-border-tertiary border-b py-3" key={player.id}>
            <Link
              className="font-medium text-text-primary hover:text-brand"
              href={`/players/${player.id}`}
            >
              {player.name}
            </Link>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <MetricCell label="Recuperación">
                <RecoveryScale
                  alertAtOrBelow={wellnessLimits?.recovery ?? null}
                  size="sm"
                  value={entry?.recovery ?? null}
                />
              </MetricCell>
              <MetricCell label="Energía">
                <EnergyScale
                  alertAtOrBelow={wellnessLimits?.energy ?? null}
                  size="sm"
                  value={entry?.energy ?? null}
                />
              </MetricCell>
              <MetricCell label="Agujetas">
                <SorenessScale
                  alertAtOrAbove={wellnessLimits?.soreness ?? null}
                  size="sm"
                  value={entry?.soreness ?? null}
                />
              </MetricCell>
              <MetricCell label="Sueño">
                <SleepHoursNumber
                  alertAtOrBelow={wellnessLimits?.sleepHours ?? null}
                  value={entry?.sleepHours ?? null}
                />
              </MetricCell>
              <MetricCell label="Calidad">
                <SleepQualityScale
                  size="sm"
                  value={entry?.sleepQuality ?? null}
                />
              </MetricCell>
              <MetricCell label="RPE">
                <RpeNumber value={entry?.rpe ?? null} />
              </MetricCell>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
