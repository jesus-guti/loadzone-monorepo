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
  readonly hint: string;
};

export const PHYSICAL_TESTS = {
  CMJ: {
    label: "CMJ",
    unit: "cm",
    min: 5,
    max: 100,
    decimals: 1,
    hint: "Salto con contramovimiento, manos en la cadera. Si haces varios saltos, anota la media.",
  },
  SPRINT_10M: {
    label: "Sprint 10 m",
    unit: "s",
    min: 1,
    max: 4,
    decimals: 2,
    hint: "Anota el mejor tiempo.",
  },
  SPRINT_20M: {
    label: "Sprint 20 m",
    unit: "s",
    min: 2,
    max: 7,
    decimals: 2,
    hint: "Anota el mejor tiempo.",
  },
  VERTICAL_JUMP: {
    label: "Salto vertical",
    unit: "cm",
    min: 5,
    max: 120,
    decimals: 1,
    hint: "Anota el mejor salto. Repite siempre el mismo protocolo.",
  },
  HORIZONTAL_JUMP: {
    label: "Salto horizontal",
    unit: "cm",
    min: 50,
    max: 400,
    decimals: 0,
    hint: "Anota el mejor salto, en centímetros.",
  },
  BODY_WEIGHT: {
    label: "Peso",
    unit: "kg",
    min: 25,
    max: 180,
    decimals: 1,
    hint: "Mismo momento del día y misma ropa.",
  },
} as const satisfies Record<PhysicalTestKind, PhysicalTest>;

export function isPhysicalTestKind(value: unknown): value is PhysicalTestKind {
  return typeof value === "string" && Object.hasOwn(PHYSICAL_TESTS, value);
}

export const PHYSICAL_TEST_KINDS: readonly PhysicalTestKind[] =
  Object.keys(PHYSICAL_TESTS).filter(isPhysicalTestKind);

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

/** Null when the number can be stored as a result of that test. */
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
  return message
    ? { status: "invalid", message }
    : { status: "valid", value };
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
