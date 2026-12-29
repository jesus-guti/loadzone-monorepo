"use client";

import {
  PHYSICAL_TEST_KINDS,
  PHYSICAL_TESTS,
} from "@repo/database/physical-tests";
import { buttonVariants } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { DashboardPlayer } from "@/features/dashboard/dashboard-state";
import { PlayerSwitcher } from "@/features/dashboard/player-switcher";
import { SquadTestEvolution } from "./squad-test-evolution";
import { TestEvolution } from "./test-evolution";
import {
  buildSquadEvolution,
  buildTestTimeline,
  latestTestKind,
  type TestResult,
} from "./test-history";
import { TestTimeline } from "./test-timeline";
import { type TestsView, testsHref } from "./url";

function revealPill(pill: HTMLAnchorElement | null): void {
  pill?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

function ViewLink({
  view,
  current,
  children,
}: {
  readonly view: TestsView;
  readonly current: boolean;
  readonly children: string;
}): React.JSX.Element {
  return (
    <Link
      aria-current={current ? "page" : false}
      className={cn(
        buttonVariants({ variant: current ? "default" : "outline" }),
        "h-11 px-4"
      )}
      href={testsHref(view)}
    >
      {children}
    </Link>
  );
}

export function TestsAnalysis({
  view,
  players,
  results,
  today,
}: {
  readonly view: TestsView;
  readonly players: readonly DashboardPlayer[];
  readonly results: readonly TestResult[];
  readonly today: string;
}): React.JSX.Element {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const firstTested = players.find((player) =>
    results.some((result) => result.playerId === player.id)
  );

  if (!firstTested) {
    return (
      <div className="flex flex-col items-center gap-3 p-8 text-center">
        <p className="text-sm text-text-secondary">
          Todavía no hay resultados. Anótalos en la sección Test de una sesión.
        </p>
        <Link
          className="flex min-h-11 items-center font-medium text-sm text-text-primary underline underline-offset-4"
          href="/sessions"
        >
          Ir a Sesiones
        </Link>
      </div>
    );
  }

  const kinds = PHYSICAL_TEST_KINDS.filter((kind) =>
    results.some((result) => result.kind === kind)
  );

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-6 p-4 pt-0 pb-24 md:pb-4">
      <TestTimeline
        kinds={kinds}
        occasions={buildTestTimeline(results)}
        today={today}
      />

      <nav aria-label="Vista" className="flex gap-2">
        <ViewLink
          current={view.by === "test"}
          view={{
            by: "test",
            kind: view.by === "test" ? view.kind : latestTestKind(results),
          }}
        >
          Por test
        </ViewLink>
        <ViewLink
          current={view.by === "player"}
          view={{ by: "player", playerId: firstTested.id }}
        >
          Por jugador
        </ViewLink>
      </nav>

      {view.by === "test" ? (
        <div className="space-y-4">
          <nav aria-label="Tests" className="flex gap-2 overflow-x-auto p-1">
            {kinds.map((option) => (
              <Link
                {...(option === view.kind && {
                  "aria-current": "page" as const,
                  ref: revealPill,
                })}
                className={cn(
                  "flex h-11 shrink-0 items-center rounded-full border px-4 font-medium text-sm focus-visible:outline-2 focus-visible:outline-ring",
                  option === view.kind
                    ? "border-transparent bg-text-primary text-bg-primary"
                    : "border-border-secondary text-text-secondary hover:text-text-primary"
                )}
                href={testsHref({ by: "test", kind: option })}
                key={option}
              >
                {PHYSICAL_TESTS[option].label}
              </Link>
            ))}
          </nav>
          <SquadTestEvolution
            evolution={buildSquadEvolution({
              kind: view.kind,
              players,
              results,
            })}
            key={view.kind}
            kind={view.kind}
            today={today}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex max-w-sm">
            <PlayerSwitcher
              onSelect={(playerId) =>
                startTransition(() => {
                  router.push(testsHref({ by: "player", playerId }));
                })
              }
              pending={pending}
              players={players}
              selectedId={view.playerId}
            />
          </div>
          <TestEvolution
            key={view.playerId}
            results={results.filter(
              (result) => result.playerId === view.playerId
            )}
            today={today}
          />
        </div>
      )}
    </div>
  );
}
