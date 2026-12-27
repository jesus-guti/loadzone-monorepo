import Link from "next/link";
import type { ReactElement } from "react";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessColumn } from "@/lib/wellness-columns";
import type { WellnessLimits } from "@/lib/wellness-limits";
import { WellnessResult } from "./team-wellness-comparison-metrics";
import {
  columnValue,
  getLatestEntry,
  resultLabel,
} from "./team-wellness-workspace.utils";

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
  readonly columns: readonly WellnessColumn[];
  readonly players: TeamWellnessPlayer[];
  readonly wellnessLimits?: WellnessLimits | null;
};

export function TeamWellnessComparisonList({
  players,
  columns,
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
              {columns.map((column) => (
                <MetricCell
                  key={column.key}
                  label={resultLabel(column, columns)}
                >
                  <WellnessResult
                    column={column}
                    limits={wellnessLimits}
                    value={columnValue(entry, column)}
                    view="list"
                  />
                </MetricCell>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
