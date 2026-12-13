import type { Formation, SubstitutionInput } from "./derive";

export const STARTER_COUNT = 11;

/** Pitch slots; the index is the starter's stored sort order. */
export type Slots = readonly (string | null)[];

const OUTFIELD_LINES: Record<Formation, readonly number[]> = {
  F_4_4_2: [4, 4, 2],
  F_4_3_3: [4, 3, 3],
  F_4_2_3_1: [4, 2, 3, 1],
  F_3_5_2: [3, 5, 2],
  F_5_3_2: [5, 3, 2],
  F_5_4_1: [5, 4, 1],
  F_3_4_3: [3, 4, 3],
};

/** Slot indexes per line, goalkeeper first. */
export function formationLines(formation: Formation): number[][] {
  let next = 0;
  return [1, ...OUTFIELD_LINES[formation]].map((size) =>
    Array.from({ length: size }, () => {
      next += 1;
      return next - 1;
    })
  );
}

export function toSlots(
  starterIds: readonly string[],
  rosterIds: ReadonlySet<string>
): Slots {
  return Array.from({ length: STARTER_COUNT }, (_, index) => {
    const id = starterIds[index];
    return id && rosterIds.has(id) ? id : null;
  });
}

function isSlotTarget(target: number | null): target is number {
  return (
    typeof target === "number" &&
    Number.isInteger(target) &&
    target >= 0 &&
    target < STARTER_COUNT
  );
}

/** Moves one player into a slot. A starter swaps. Anyone else leaves the bench. */
export function assignSlot(
  slots: Slots,
  bench: readonly string[],
  target: number | null,
  playerId: string | null
): { readonly slots: Slots; readonly bench: readonly string[] } {
  if (!isSlotTarget(target)) {
    return { slots, bench };
  }
  const occupant = slots[target] ?? null;
  if (playerId === null) {
    if (occupant === null) {
      return { slots, bench };
    }
    return {
      slots: slots.map((id, index) => (index === target ? null : id)),
      bench,
    };
  }
  const from = slots.indexOf(playerId);
  if (from === target) {
    return { slots, bench };
  }
  if (from >= 0) {
    return {
      slots: slots.map((id, index) => {
        if (index === from) {
          return occupant;
        }
        if (index === target) {
          return playerId;
        }
        return id;
      }),
      bench,
    };
  }
  const withoutPlayer = bench.filter((id) => id !== playerId);
  const nextBench =
    withoutPlayer.length === bench.length ? bench : withoutPlayer;
  return {
    slots: slots.map((id, index) => (index === target ? playerId : id)),
    bench:
      occupant !== null && !nextBench.includes(occupant)
        ? [...nextBench, occupant]
        : nextBench,
  };
}

export type PitchState = {
  readonly onPitch: ReadonlySet<string>;
  readonly available: ReadonlySet<string>;
};

type ChangeInput = {
  readonly starterIds: readonly string[];
  readonly benchIds: readonly string[];
  readonly substitutions: readonly SubstitutionInput[];
};

function replay(input: ChangeInput): PitchState & { error: string | null } {
  const onPitch = new Set(input.starterIds);
  const available = new Set(input.benchIds);
  const ordered = [...input.substitutions].sort((a, b) => a.minute - b.minute);
  let error: string | null = null;
  for (const change of ordered) {
    if (!onPitch.delete(change.playerOutId)) {
      error ??= `Cambio del minuto ${change.minute}: quien sale no está en el campo`;
    }
    if (change.playerInId === null) {
      continue;
    }
    if (available.delete(change.playerInId)) {
      onPitch.add(change.playerInId);
    } else {
      error ??= `Cambio del minuto ${change.minute}: quien entra no está disponible en el banquillo`;
    }
  }
  return { onPitch, available, error };
}

/** Who is on the pitch, and who can still come on, after every change. */
export function pitchState(input: ChangeInput): PitchState {
  return replay(input);
}

export function substitutionError(input: ChangeInput): string | null {
  return replay(input).error;
}

const WHITESPACE = /\s+/;

export function shortName(name: string): string {
  const [first = "", second] = name.trim().split(WHITESPACE);
  return second ? `${first} ${second.charAt(0)}.` : first;
}

export function initials(name: string): string {
  const letters = name
    .trim()
    .split(WHITESPACE)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return letters.length > 0 ? letters : "?";
}
