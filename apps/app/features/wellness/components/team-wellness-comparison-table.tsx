import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import Link from "next/link";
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

type TeamWellnessComparisonRowProperties = {
  readonly player: TeamWellnessPlayer;
  readonly wellnessLimits?: WellnessLimits | null;
};

function TeamWellnessComparisonRow({
  player,
  wellnessLimits,
}: TeamWellnessComparisonRowProperties) {
  const entry = getLatestEntry(player);

  return (
    <TableRow className="border-0 hover:bg-bg-secondary/40">
      <TableCell className="py-2 pl-0">
        <Link
          className="font-medium text-text-primary hover:text-brand"
          href={`/players/${player.id}`}
        >
          {player.name}
        </Link>
      </TableCell>
      <TableCell className="hidden py-2 md:table-cell">
        <RecoveryScale
          alertAtOrBelow={wellnessLimits?.recovery ?? null}
          size="sm"
          value={entry?.recovery ?? null}
        />
      </TableCell>
      <TableCell className="hidden py-2 md:table-cell">
        <EnergyScale
          alertAtOrBelow={wellnessLimits?.energy ?? null}
          size="sm"
          value={entry?.energy ?? null}
        />
      </TableCell>
      <TableCell className="hidden py-2 md:table-cell">
        <SorenessScale
          alertAtOrAbove={wellnessLimits?.soreness ?? null}
          size="sm"
          value={entry?.soreness ?? null}
        />
      </TableCell>
      <TableCell className="hidden py-2 tabular-nums md:table-cell">
        <SleepHoursNumber
          alertAtOrBelow={wellnessLimits?.sleepHours ?? null}
          labelled
          value={entry?.sleepHours ?? null}
        />
      </TableCell>
      <TableCell className="hidden py-2 md:table-cell">
        <SleepQualityScale size="sm" value={entry?.sleepQuality ?? null} />
      </TableCell>
      <TableCell className="hidden py-2 pr-0 tabular-nums md:table-cell">
        <RpeNumber labelled value={entry?.rpe ?? null} />
      </TableCell>
    </TableRow>
  );
}

type TeamWellnessComparisonTableProperties = {
  readonly players: TeamWellnessPlayer[];
  readonly wellnessLimits?: WellnessLimits | null;
};

export function TeamWellnessComparisonTable({
  players,
  wellnessLimits,
}: TeamWellnessComparisonTableProperties) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          <TableHead className="pl-0" rowSpan={2}>
            Jugador
          </TableHead>
          <TableHead className="text-center" colSpan={5}>
            Pre sesión
          </TableHead>
          <TableHead className="text-center">Post sesión</TableHead>
        </TableRow>
        <TableRow className="border-0 hover:bg-transparent">
          <TableHead>Recuperación</TableHead>
          <TableHead>Energía</TableHead>
          <TableHead>Agujetas</TableHead>
          <TableHead>Sueño</TableHead>
          <TableHead>Calidad</TableHead>
          <TableHead>RPE</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {players.map((player) => (
          <TeamWellnessComparisonRow
            key={player.id}
            player={player}
            wellnessLimits={wellnessLimits}
          />
        ))}
      </TableBody>
    </Table>
  );
}
