/**
 * Physical Test registry: the one source of truth for each test's label, unit,
 * limits and precision. Client-safe; import from `@repo/database/physical-tests`.
 */

import type { PhysicalTestKind as PersistedPhysicalTestKind } from "./generated/client";

export type PhysicalTestKind = PersistedPhysicalTestKind;

export type PhysicalTest = {
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly decimals: number;
  readonly maxAttempts: number;
  readonly hint: string;
};

export const PHYSICAL_TESTS = {
  CMJ: {
    label: "CMJ",
    unit: "cm",
    min: 5,
    max: 100,
    decimals: 1,
    maxAttempts: 3,
    hint: "Salto con contramovimiento, manos en la cadera.",
  },
  SPRINT_10M: {
    label: "Sprint 10 m",
    unit: "s",
    min: 1,
    max: 4,
    decimals: 2,
    maxAttempts: 3,
    hint: "Misma salida y misma superficie siempre.",
  },
  SPRINT_20M: {
    label: "Sprint 20 m",
    unit: "s",
    min: 2,
    max: 7,
    decimals: 2,
    maxAttempts: 3,
    hint: "Misma salida y misma superficie siempre.",
  },
  HORIZONTAL_JUMP: {
    label: "Salto horizontal",
    unit: "cm",
    min: 50,
    max: 400,
    decimals: 0,
    maxAttempts: 3,
    hint: "En centímetros, hasta el talón más atrasado.",
  },
  BODY_WEIGHT: {
    label: "Peso",
    unit: "kg",
    min: 25,
    max: 180,
    decimals: 1,
    maxAttempts: 1,
    hint: "Mismo momento del día y misma ropa.",
  },
} as const satisfies Record<PhysicalTestKind, PhysicalTest>;

export function isPhysicalTestKind(value: unknown): value is PhysicalTestKind {
  return typeof value === "string" && Object.hasOwn(PHYSICAL_TESTS, value);
}

export const PHYSICAL_TEST_KINDS: readonly PhysicalTestKind[] =
  Object.keys(PHYSICAL_TESTS).filter(isPhysicalTestKind);

/** "CMJ, Peso" in registry order, or null when there is nothing to name. */
export function testListLabel(
  kinds: readonly PhysicalTestKind[]
): string | null {
  const labels = PHYSICAL_TEST_KINDS.filter((kind) => kinds.includes(kind)).map(
    (kind) => PHYSICAL_TESTS[kind].label
  );
  return labels.length > 0 ? labels.join(", ") : null;
}

export type ParsedTestValue =
  | { readonly status: "empty" }
  | { readonly status: "valid"; readonly value: number }
  | { readonly status: "invalid"; readonly message: string };

const NUMBER_PATTERN = /^\d+(?:[.,](\d+))?$/;

export function formatTestValue(kind: PhysicalTestKind, value: number): string {
  return value.toFixed(PHYSICAL_TESTS[kind].decimals).replace(".", ",");
}

function decimalsMessage(decimals: number): string {
  if (decimals === 0) {
    return "Sin decimales";
  }
  return `Máximo ${decimals} ${decimals === 1 ? "decimal" : "decimales"}`;
}

/** Null when the number can be stored as an attempt at that test. */
export function testValueError(
  kind: PhysicalTestKind,
  value: number
): string | null {
  const { min, max, unit, decimals } = PHYSICAL_TESTS[kind];
  if (!(value >= min && value <= max)) {
    return `Entre ${formatTestValue(kind, min)} y ${formatTestValue(kind, max)} ${unit}`;
  }
  return Number(value.toFixed(decimals)) === value
    ? null
    : decimalsMessage(decimals);
}

export function parseTestValue(
  kind: PhysicalTestKind,
  raw: string
): ParsedTestValue {
  const text = raw.trim();
  if (text === "") {
    return { status: "empty" };
  }
  const match = NUMBER_PATTERN.exec(text);
  if (!match) {
    return { status: "invalid", message: "Escribe solo un número" };
  }
  const { decimals } = PHYSICAL_TESTS[kind];
  // Counted on the text so that "1.000" is never read as one thousand or one.
  if ((match[1]?.length ?? 0) > decimals) {
    return { status: "invalid", message: decimalsMessage(decimals) };
  }
  const value = Number(text.replace(",", "."));
  const message = testValueError(kind, value);
  return message ? { status: "invalid", message } : { status: "valid", value };
}

/** Null when the attempts can be stored together as one result. */
export function testAttemptsError(
  kind: PhysicalTestKind,
  attempts: readonly number[]
): string | null {
  const { maxAttempts } = PHYSICAL_TESTS[kind];
  if (attempts.length > maxAttempts) {
    return `Máximo ${maxAttempts} ${maxAttempts === 1 ? "intento" : "intentos"}`;
  }
  for (const attempt of attempts) {
    const message = testValueError(kind, attempt);
    if (message) {
      return message;
    }
  }
  return null;
}

/** The result of a test: its mean attempt, at the precision of the test. */
export function meanAttempt(
  kind: PhysicalTestKind,
  attempts: readonly number[]
): number | null {
  if (attempts.length === 0) {
    return null;
  }
  // Summed in whole units, where halves round up instead of drifting.
  const scale = 10 ** PHYSICAL_TESTS[kind].decimals;
  const total = attempts.reduce(
    (sum, attempt) => sum + Math.round(attempt * scale),
    0
  );
  return Math.round(total / attempts.length) / scale;
}

export function formatTestDelta(kind: PhysicalTestKind, delta: number): string {
  const { unit, decimals } = PHYSICAL_TESTS[kind];
  const rounded = Number(delta.toFixed(decimals));
  if (rounded === 0) {
    return "sin cambio";
  }
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${formatTestValue(kind, Math.abs(rounded))} ${unit}`;
}
