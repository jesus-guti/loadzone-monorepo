import type { PlayerStatus } from "@repo/database";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import {
  evaluateImmediateWellnessFlags,
  type ImmediateWellnessFlag,
  type WellnessLimits,
  type WellnessMetric,
} from "@/lib/wellness-limits";

const WELLNESS_ALERT_LABELS: Record<WellnessMetric, string> = {
  recovery: "Recuperación",
  energy: "Energía",
  soreness: "Agujetas",
  sleepHours: "Sueño",
  sleepQuality: "Calidad del sueño",
};

export type WellnessAlertDisplay = ImmediateWellnessFlag & {
  label: string;
};

const NAME_WORD_SPLIT_PATTERN = /\s+/;

export type DailyPlayerState =
  | "ALERT"
  | "COMPLETED"
  | "EXEMPTED"
  | "NOT_COMPLETED";

export type TeamWellnessWorkspaceSummary = {
  alertCount: number;
  energyAverage: number | null;
  pendingCount: number;
  postCompletedCount: number;
  preCompletedCount: number;
  recoveryAverage: number | null;
  sorenessAverage: number | null;
};

export function getLatestEntry(
  player: TeamWellnessPlayer
): TeamWellnessPlayer["entries"][number] | undefined {
  return player.entries[0];
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(NAME_WORD_SPLIT_PATTERN)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export type WellnessTrafficTone = "bad" | "good" | "neutral" | "watch";

/** Clase de valor numérico wellness (semáforo). */
export function wellnessValueClass(tone: WellnessTrafficTone): string {
  switch (tone) {
    case "good":
      return "text-success";
    case "watch":
      return "text-premium";
    case "bad":
      return "text-danger";
    case "neutral":
      return "text-text-primary";
    default:
      return "text-text-primary";
  }
}

/** Clase de etiqueta pequeña acoplada al mismo estado. */
export function wellnessLabelClass(tone: WellnessTrafficTone): string {
  switch (tone) {
    case "good":
      return "text-success/90";
    case "watch":
      return "text-premium/90";
    case "bad":
      return "text-danger/90";
    case "neutral":
      return "text-text-tertiary";
    default:
      return "text-text-tertiary";
  }
}

/** Fill class for summary average meters (same traffic map as value/label). */
export function wellnessAverageFillClass(tone: WellnessTrafficTone): string {
  switch (tone) {
    case "good":
      return "bg-success";
    case "watch":
      return "bg-premium";
    case "bad":
      return "bg-danger";
    case "neutral":
      return "bg-text-secondary";
    default:
      return "bg-text-secondary";
  }
}

/** Alerta si el valor es bajo (recuperación, energía). */
export function toneForLowerIsBetter(
  value: number | null | undefined,
  alertAtOrBelow: number | null | undefined
): WellnessTrafficTone {
  if (
    value === undefined ||
    value === null ||
    alertAtOrBelow === undefined ||
    alertAtOrBelow === null
  ) {
    return "neutral";
  }

  if (value <= alertAtOrBelow) {
    return "bad";
  }

  if (value <= alertAtOrBelow + 1) {
    return "watch";
  }

  return "good";
}

/** Alerta si el valor es alto (agujetas). */
export function toneForHigherIsWorse(
  value: number | null | undefined,
  alertAtOrAbove: number | null | undefined
): WellnessTrafficTone {
  if (
    value === undefined ||
    value === null ||
    alertAtOrAbove === undefined ||
    alertAtOrAbove === null
  ) {
    return "neutral";
  }

  if (value >= alertAtOrAbove) {
    return "bad";
  }

  if (value >= alertAtOrAbove - 1) {
    return "watch";
  }

  return "good";
}

/** Ratio completados / plantilla (pre o post). */
export function toneCompletionRatio(
  completed: number,
  total: number
): WellnessTrafficTone {
  if (total === 0) {
    return "neutral";
  }

  if (completed === total) {
    return "good";
  }

  if (completed === 0) {
    return "bad";
  }

  return "watch";
}

/** Formularios aún sin cerrar (pre + post). */
export function tonePendingWorkload(
  pending: number,
  total: number
): WellnessTrafficTone {
  if (total === 0) {
    return "neutral";
  }

  if (pending === 0) {
    return "good";
  }

  if (pending <= Math.ceil(total / 2)) {
    return "watch";
  }

  return "bad";
}

/** Densidad de alertas en plantilla (resumen agregado). */
export function toneAlertDensity(
  alertCount: number,
  totalPlayers: number
): WellnessTrafficTone {
  if (totalPlayers === 0) {
    return "neutral";
  }

  if (alertCount === 0) {
    return "good";
  }

  const heavyThreshold = Math.max(1, Math.ceil(totalPlayers / 3));

  if (alertCount >= heavyThreshold) {
    return "bad";
  }

  return "watch";
}

export function getInjuryLabel(status: PlayerStatus): string | null {
  switch (status) {
    case "INJURED":
      return "Lesionado";
    case "ILL":
      return "Enfermo";
    default:
      return null;
  }
}

export function isPlayerActiveToday(player: TeamWellnessPlayer): boolean {
  const entry = getLatestEntry(player);
  return Boolean(entry?.preFilledAt || entry?.postFilledAt);
}

export function getWellnessAlerts(
  entry: TeamWellnessPlayer["entries"][number] | undefined,
  wellnessLimits?: WellnessLimits | null
): WellnessAlertDisplay[] {
  return evaluateImmediateWellnessFlags(entry, wellnessLimits).map((flag) => ({
    ...flag,
    label: WELLNESS_ALERT_LABELS[flag.metric],
  }));
}

function isInjuredOrIll(status: PlayerStatus): boolean {
  return status === "INJURED" || status === "ILL";
}

/**
 * Within a bucket, worse readings first.
 * Lower is worse for TQR, sleep, and energy. Higher is worse for soreness.
 * Missing values sort after a real reading.
 */
function compareMetricSeverity(
  left: number | null | undefined,
  right: number | null | undefined,
  higherIsWorse: boolean
): number {
  const leftPresent = typeof left === "number" && Number.isFinite(left);
  const rightPresent = typeof right === "number" && Number.isFinite(right);
  if (!(leftPresent || rightPresent)) {
    return 0;
  }
  if (!leftPresent) {
    return 1;
  }
  if (!rightPresent) {
    return -1;
  }
  return higherIsWorse ? right - left : left - right;
}

function compareEntrySeverity(
  left: TeamWellnessPlayer["entries"][number] | undefined,
  right: TeamWellnessPlayer["entries"][number] | undefined
): number {
  const checks: readonly [
    number | null | undefined,
    number | null | undefined,
    boolean,
  ][] = [
    [left?.recovery, right?.recovery, false],
    [left?.soreness, right?.soreness, true],
    [left?.sleepHours, right?.sleepHours, false],
    [left?.sleepQuality, right?.sleepQuality, false],
    [left?.energy, right?.energy, false],
  ];
  for (const [leftValue, rightValue, higherIsWorse] of checks) {
    const compared = compareMetricSeverity(
      leftValue,
      rightValue,
      higherIsWorse
    );
    if (compared !== 0) {
      return compared;
    }
  }
  return 0;
}

/** Staff Wellness roster bands. Lower sorts first. */
const ROSTER_BAND = {
  alert: 0,
  injuredOrIll: 1,
  completed: 2,
  notFilled: 3,
} as const;

/**
 * Cards and list share this order. Alerts, then injured or ill, then other
 * completed check-ins, then players who have not filled in. Worse TQR,
 * soreness, sleep, and energy come before the name inside a band. An alert
 * outranks injury. riskLevel is ignored.
 */
function wellnessSortBucket(
  player: TeamWellnessPlayer,
  wellnessLimits?: WellnessLimits | null
): number {
  const alertCount = getWellnessAlerts(
    getLatestEntry(player),
    wellnessLimits
  ).length;
  if (alertCount > 0) {
    return ROSTER_BAND.alert;
  }
  if (isInjuredOrIll(player.status)) {
    return ROSTER_BAND.injuredOrIll;
  }
  if (listPendingPlayers([player]).length > 0) {
    return ROSTER_BAND.notFilled;
  }
  return ROSTER_BAND.completed;
}

export function sortPlayersByWellnessPriority(
  players: TeamWellnessPlayer[],
  wellnessLimits?: WellnessLimits | null
): TeamWellnessPlayer[] {
  return [...players].sort((left, right) => {
    const leftBucket = wellnessSortBucket(left, wellnessLimits);
    const rightBucket = wellnessSortBucket(right, wellnessLimits);
    if (leftBucket !== rightBucket) {
      return leftBucket - rightBucket;
    }

    if (leftBucket === ROSTER_BAND.alert) {
      const leftAlerts = getWellnessAlerts(
        getLatestEntry(left),
        wellnessLimits
      ).length;
      const rightAlerts = getWellnessAlerts(
        getLatestEntry(right),
        wellnessLimits
      ).length;
      if (leftAlerts !== rightAlerts) {
        return rightAlerts - leftAlerts;
      }
    }

    const byReading = compareEntrySeverity(
      getLatestEntry(left),
      getLatestEntry(right)
    );
    if (byReading !== 0) {
      return byReading;
    }

    return left.name.localeCompare(right.name, "es", { sensitivity: "base" });
  });
}

export function getDailyPlayerState(
  player: TeamWellnessPlayer,
  wellnessLimits?: WellnessLimits | null
): DailyPlayerState {
  const entry = getLatestEntry(player);
  const hasWellnessAlert = getWellnessAlerts(entry, wellnessLimits).length > 0;

  if (entry?.physioAlert || hasWellnessAlert) {
    return "ALERT";
  }

  if (entry?.preFilledAt && entry?.postFilledAt) {
    return "COMPLETED";
  }

  if (player.injuryExemptOnEvaluatedDay) {
    return "EXEMPTED";
  }

  return "NOT_COMPLETED";
}

export function getDailyStateLabel(state: DailyPlayerState): string {
  switch (state) {
    case "ALERT":
      return "Alerta";
    case "COMPLETED":
      return "Completado";
    case "EXEMPTED":
      return "Exento";
    case "NOT_COMPLETED":
      return "Pendiente";
  }
}

export function formatAverage(value: number | null): string {
  if (value === null) {
    return "—";
  }

  return value.toFixed(1);
}

/** Bootstrap form bounds for visual average fill (not new metrics). */
export const WELLNESS_AVERAGE_SCALE = {
  recovery: 10,
  energy: 5,
  soreness: 5,
} as const;

export type WellnessAverageMetric = keyof typeof WELLNESS_AVERAGE_SCALE;

/**
 * Progress percent for a team mean against the form template max.
 * Returns null when there is no average to render.
 */
export function averageProgressPercent(
  value: number | null,
  metric: WellnessAverageMetric
): number | null {
  if (value === null) {
    return null;
  }

  const max = WELLNESS_AVERAGE_SCALE[metric];
  if (max <= 0) {
    return null;
  }

  return Math.max(0, Math.min(100, (value / max) * 100));
}

/**
 * Players who still owe pre and/or post (post expected).
 * Workspace has no session-end signal; pending = missing either fill.
 * Injury-exempt players (JES-53) are not pending — they do not owe check-in.
 */
export function listPendingPlayers(
  players: TeamWellnessPlayer[]
): TeamWellnessPlayer[] {
  return players.filter((player) => {
    if (player.injuryExemptOnEvaluatedDay) {
      return false;
    }
    const entry = getLatestEntry(player);
    return !(entry?.preFilledAt && entry?.postFilledAt);
  });
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  return (
    values.reduce((sum: number, value: number) => sum + value, 0) /
    values.length
  );
}

export function buildWellnessSummary(
  players: TeamWellnessPlayer[],
  wellnessLimits?: WellnessLimits | null
): TeamWellnessWorkspaceSummary {
  const todayEntries = players.flatMap((player) => player.entries);
  const recoveryValues = todayEntries
    .map((entry) => entry.recovery)
    .filter((value): value is number => typeof value === "number");
  const energyValues = todayEntries
    .map((entry) => entry.energy)
    .filter((value): value is number => typeof value === "number");
  const sorenessValues = todayEntries
    .map((entry) => entry.soreness)
    .filter((value): value is number => typeof value === "number");
  const pendingPlayers = listPendingPlayers(players);

  return {
    alertCount: players.filter((player) => {
      const state = getDailyPlayerState(player, wellnessLimits);
      return state === "ALERT";
    }).length,
    energyAverage: average(energyValues),
    pendingCount: pendingPlayers.length,
    postCompletedCount: players.filter((player) =>
      Boolean(getLatestEntry(player)?.postFilledAt)
    ).length,
    preCompletedCount: players.filter((player) =>
      Boolean(getLatestEntry(player)?.preFilledAt)
    ).length,
    recoveryAverage: average(recoveryValues),
    sorenessAverage: average(sorenessValues),
  };
}
