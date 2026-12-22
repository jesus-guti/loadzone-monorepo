export type WellnessTrafficTone = "bad" | "good" | "neutral" | "watch";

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

/** Same gravity bands as the RPE slider fill (0–10, higher is worse). */
export function rpeTrafficTone(value: number): WellnessTrafficTone {
  const ratio = value / 10;
  if (ratio <= 0.4) {
    return "good";
  }
  if (ratio <= 0.7) {
    return "watch";
  }
  return "bad";
}

/** Warn at low recovery or energy. */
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

/** Warn at high soreness. */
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
