import type { ExternalLoad } from "./generated/client";

type Split = Pick<
  ExternalLoad,
  | "teamSessionId"
  | "playerId"
  | "split"
  | "minutesPlayed"
  | "distanceM"
  | "hsrM"
  | "playerLoad"
  | "accelerationsOver3"
>;

export const MIN_COMPARISON_MINUTES = 60;

export function deriveExternalLoadMetrics(rows: readonly Split[]) {
  const first = new Map<string, number>();
  const second = new Map<string, number>();
  for (const row of rows) {
    if (row.teamSessionId !== rows[0].teamSessionId) {
      throw new Error("External load comparisons require a single session");
    }
    if (row.split === "1st.half") {
      first.set(row.playerId, row.distanceM);
    } else if (row.split === "2nd.half") {
      second.set(row.playerId, row.distanceM);
    }
  }

  const totals = rows.filter((row) => row.split === "all");
  const drops = new Map<string, number>();
  for (const { playerId, minutesPlayed } of totals) {
    const start = first.get(playerId);
    const end = second.get(playerId);
    if (minutesPlayed >= MIN_COMPARISON_MINUTES && start && end !== undefined) {
      drops.set(playerId, ((start - end) * 100) / start);
    }
  }
  const teamDrop =
    drops.size > 1
      ? [...drops.values()].reduce((sum, drop) => sum + drop, 0) / drops.size
      : null;

  return new Map(
    totals.map((row) => [
      row.playerId,
      playerMetrics(row, drops.get(row.playerId) ?? null, teamDrop),
    ])
  );
}

function playerMetrics(
  row: Split,
  drop: number | null,
  teamDrop: number | null
) {
  const { minutesPlayed, distanceM, hsrM, accelerationsOver3 } = row;
  if (!(minutesPlayed > 0)) {
    throw new Error("External load requires positive minutes played");
  }
  const rates = {
    metersPerMinute: distanceM / minutesPlayed,
    playerLoadPerMinute: row.playerLoad / minutesPlayed,
    hsrMetersPerMinute: hsrM / minutesPlayed,
    accelerationsOver3PerMinute: accelerationsOver3 / minutesPlayed,
  };
  if (minutesPlayed < MIN_COMPARISON_MINUTES) {
    return { ...rates, sampleLabel: "muestra corta" } as const;
  }
  return {
    ...rates,
    sampleLabel: null,
    hsrPercent: distanceM > 0 ? (hsrM * 100) / distanceM : null,
    accelerationsOver3,
    secondHalfDropPercent: drop,
    dropVsTeamPoints:
      drop === null || teamDrop === null ? null : drop - teamDrop,
  } as const;
}
