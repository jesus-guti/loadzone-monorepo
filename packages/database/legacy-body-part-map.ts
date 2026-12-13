/**
 * Best-effort legacy InjuryReport bodyPart/side → BodyRegion catalog ids (JES-50 HITL A).
 * Mirrors migration SQL heuristic for unit tests and tooling.
 */

import {
  BODY_REGION_IDS,
  type BodyRegionCatalogId,
} from "./body-region-catalog";

export type LegacyInjurySide =
  | "LEFT"
  | "RIGHT"
  | "BILATERAL"
  | "CENTRAL"
  | null;

type LateralBase =
  | "SHOULDER"
  | "UPPER_ARM"
  | "ELBOW"
  | "WRIST_HAND"
  | "HIP_GROIN"
  | "GLUTE"
  | "THIGH_FRONT"
  | "THIGH_BACK"
  | "KNEE"
  | "SHIN"
  | "CALF"
  | "ANKLE"
  | "FOOT";

type CentralBase =
  | "HEAD"
  | "NECK"
  | "CHEST"
  | "ABDOMEN"
  | "UPPER_BACK"
  | "LOWER_BACK";

function normalizeBodyPart(bodyPart: string): string {
  return bodyPart.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

const BASE_PATTERNS: readonly (readonly [RegExp, CentralBase | LateralBase])[] =
  [
    [/(cabeza|head|craneo|cranium|skull)/, "HEAD"],
    [/(cuello|neck|cervical)/, "NECK"],
    [/(hombro|shoulder)/, "SHOULDER"],
    [/(codo|elbow)/, "ELBOW"],
    [/(muneca|wrist|mano|hand)/, "WRIST_HAND"],
    [/(brazo|upper.?arm|bicep|tricep)/, "UPPER_ARM"],
    [/(pecho|chest|torax|thorax|sternum)/, "CHEST"],
    [/(abdomen|abdominal|core)/, "ABDOMEN"],
    [/(espalda baja|lower.?back|lumbar)/, "LOWER_BACK"],
    [/(espalda alta|upper.?back|dorsal)/, "UPPER_BACK"],
    [/(espalda|back)/, "UPPER_BACK"],
    [/(cadera|hip|ingle|groin|adductor)/, "HIP_GROIN"],
    [/(gluteo|glute|nalga|buttock)/, "GLUTE"],
    [
      /(isquio|hamstring|muslo posterior|thigh.?back|posterior.?thigh)/,
      "THIGH_BACK",
    ],
    [
      /(cuadricep|quad|muslo anterior|thigh.?front|anterior.?thigh)/,
      "THIGH_FRONT",
    ],
    [/(muslo|thigh)/, "THIGH_FRONT"],
    [/(rodilla|knee)/, "KNEE"],
    [/(gemelo|pantorrilla|calf)/, "CALF"],
    [/(tibia|shin|pierna anterior|lower.?leg)/, "SHIN"],
    [/(tobillo|ankle)/, "ANKLE"],
    [/(pie|foot|talon|heel)/, "FOOT"],
  ];

function resolveBase(normalized: string): CentralBase | LateralBase | null {
  for (const [pattern, base] of BASE_PATTERNS) {
    if (pattern.test(normalized)) {
      return base;
    }
  }
  return null;
}

const CENTRAL_BASES = new Set<string>([
  "HEAD",
  "NECK",
  "CHEST",
  "ABDOMEN",
  "UPPER_BACK",
  "LOWER_BACK",
]);

function assertCatalogId(value: string): BodyRegionCatalogId {
  if (!(BODY_REGION_IDS as readonly string[]).includes(value)) {
    throw new Error(`Mapped id not in catalog: ${value}`);
  }
  return value as BodyRegionCatalogId;
}

function expandLateral(
  base: LateralBase,
  side: LegacyInjurySide
): BodyRegionCatalogId[] {
  if (side === "LEFT") {
    return [assertCatalogId(`${base}_L`)];
  }
  if (side === "RIGHT") {
    return [assertCatalogId(`${base}_R`)];
  }
  return [assertCatalogId(`${base}_L`), assertCatalogId(`${base}_R`)];
}

/**
 * Returns catalog region ids for a legacy free-text body part.
 * Empty array ⇒ orphan (store regionDetail, zero InjuryBodyRegion rows).
 */
export function mapLegacyBodyPartToRegions(
  bodyPart: string | null | undefined,
  side: LegacyInjurySide = null
): BodyRegionCatalogId[] {
  if (!bodyPart || bodyPart.trim().length === 0) {
    return [];
  }
  const base = resolveBase(normalizeBodyPart(bodyPart));
  if (!base) {
    return [];
  }
  if (CENTRAL_BASES.has(base)) {
    return [assertCatalogId(base)];
  }
  return expandLateral(base as LateralBase, side);
}

export function buildOrphanRegionDetail(args: {
  readonly bodyPart?: string | null;
  readonly side?: LegacyInjurySide;
  readonly injuryType?: string | null;
}): string | null {
  const parts = [
    args.bodyPart?.trim() || null,
    args.side ?? null,
    args.injuryType?.trim() || null,
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) {
    return null;
  }
  return parts.join(" · ");
}
