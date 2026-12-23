import {
  isPhysicalTestKind,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { civilDateToUtcMidnight } from "@repo/database/recoverable-streak";

const CIVIL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isCivilDate(value: string): boolean {
  if (!CIVIL_DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = civilDateToUtcMidnight(value);
  // Date rolls 30 February over into March instead of rejecting it.
  return (
    !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
  );
}

/** Reads the lower-case kind these URLs carry. */
export function parseTestKind(
  raw: string | string[] | undefined
): PhysicalTestKind | null {
  const kind = typeof raw === "string" ? raw.toUpperCase() : null;
  return isPhysicalTestKind(kind) ? kind : null;
}

/** Without a day, the page opens on its own default. */
export function newSessionHref(
  kind: PhysicalTestKind | null,
  date?: string
): string {
  const query = new URLSearchParams();
  if (date) {
    query.set("date", date);
  }
  if (kind) {
    query.set("test", kind.toLowerCase());
  }
  return `/sessions/new?${query}`;
}

export function testsHref(kind: PhysicalTestKind, date?: string): string {
  const query = new URLSearchParams({ test: kind.toLowerCase() });
  if (date) {
    query.set("fecha", date);
  }
  return `/tests?${query}`;
}

export function parseTestsSearchParams(
  params: {
    readonly test?: string | string[];
    readonly fecha?: string | string[];
  },
  today: string
): { kind: PhysicalTestKind; date: string } {
  const { test, fecha } = params;
  return {
    kind: parseTestKind(test) ?? "CMJ",
    date:
      typeof fecha === "string" && isCivilDate(fecha) && fecha <= today
        ? fecha
        : today,
  };
}
