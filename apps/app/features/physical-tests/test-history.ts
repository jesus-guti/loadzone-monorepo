import {
  PHYSICAL_TEST_KINDS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import type { DashboardPlayer } from "@/features/dashboard/dashboard-state";

export type DatedTestValue = {
  readonly date: string;
  readonly value: number;
};

export type TestSession = {
  readonly id: string;
  readonly title: string;
  readonly startsAt: string;
};

export type TestResult = DatedTestValue & {
  readonly playerId: string;
  readonly kind: PhysicalTestKind;
  readonly attempts: readonly number[];
  readonly session: TestSession | null;
};

export type TestOccasion = {
  readonly date: string;
  readonly session: TestSession | null;
  readonly tests: readonly {
    readonly kind: PhysicalTestKind;
    readonly players: number;
  }[];
};

export type PlayerEvolution = {
  readonly player: DashboardPlayer;
  readonly results: readonly TestResult[];
};

export function latestTestKind(
  results: readonly TestResult[]
): PhysicalTestKind {
  return results.at(-1)?.kind ?? "CMJ";
}

export function attachSessions(
  results: readonly Omit<TestResult, "session">[],
  sessions: readonly {
    readonly session: TestSession;
    readonly kinds: readonly PhysicalTestKind[];
  }[]
): TestResult[] {
  return results.map((result) => ({
    ...result,
    session:
      sessions.find(
        ({ session, kinds }) =>
          session.startsAt.startsWith(result.date) &&
          kinds.includes(result.kind)
      )?.session ?? null,
  }));
}

export function buildTestTimeline(
  results: readonly TestResult[]
): TestOccasion[] {
  const occasions = new Map<
    string,
    {
      readonly date: string;
      readonly session: TestSession | null;
      readonly players: Map<PhysicalTestKind, number>;
    }
  >();
  for (const { date, session, kind } of results) {
    const key = `${date}:${session?.id ?? ""}`;
    const occasion = occasions.get(key) ?? {
      date,
      session,
      players: new Map<PhysicalTestKind, number>(),
    };
    occasion.players.set(kind, (occasion.players.get(kind) ?? 0) + 1);
    occasions.set(key, occasion);
  }
  const startOf = ({ date, session }: Omit<TestOccasion, "tests">): string =>
    session?.startsAt ?? date;
  return [...occasions.values()]
    .sort((left, right) => startOf(left).localeCompare(startOf(right)))
    .map(({ date, session, players }) => ({
      date,
      session,
      tests: PHYSICAL_TEST_KINDS.flatMap((kind) => {
        const count = players.get(kind);
        return count ? [{ kind, players: count }] : [];
      }),
    }));
}

export function buildSquadEvolution({
  kind,
  players,
  results,
}: {
  readonly kind: PhysicalTestKind;
  readonly players: readonly DashboardPlayer[];
  readonly results: readonly TestResult[];
}): {
  readonly dates: readonly string[];
  readonly rows: readonly PlayerEvolution[];
} {
  const ofKind = results
    .filter((result) => result.kind === kind)
    .sort((left, right) => left.date.localeCompare(right.date));
  const rows = players.flatMap((player) => {
    const own = ofKind.filter((result) => result.playerId === player.id);
    return own.length > 0 ? [{ player, results: own }] : [];
  });
  const dates = [
    ...new Set(rows.flatMap((row) => row.results.map((result) => result.date))),
  ].sort();
  return { dates, rows };
}
