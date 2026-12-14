"use client";

import {
  CaretLeftIcon,
  CaretRightIcon,
  PlusIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/design-system/components/tabs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactElement, useTransition } from "react";
import {
  adjacentPlayerId,
  type DashboardPlayer,
  type DashboardQuery,
  type DashboardView,
  dashboardHref,
  isDashboardView,
  type PlayerPane,
  resolvePlayerPane,
} from "./dashboard-state";
import { PlayerFace, PlayerSwitcher } from "./player-switcher";

const PLAYER_SLOTS = [
  {
    id: "minutes",
    title: "Lesiones y minutos",
    question: "Disponibilidad y minutos jugados.",
  },
  {
    id: "internal-load",
    title: "Carga interna",
    question: "Wellness, cansancio, sueño y RPE.",
  },
  {
    id: "external-load",
    title: "Carga externa",
    question: "Carga objetiva del jugador.",
  },
  {
    id: "quadrant",
    title: "GPS y RPE",
    question: "Dónde cae el jugador en el cuadrante.",
  },
] as const;

type DashboardScreenProps = {
  readonly players: readonly DashboardPlayer[];
  readonly query: DashboardQuery;
};

function renderPlayerPane(pane: PlayerPane) {
  if (pane.status === "empty") {
    return <EmptyRoster />;
  }
  if (pane.status === "missing") {
    return (
      <p className="text-sm text-text-secondary">
        El enlace no corresponde a nadie del equipo activo. Elige otro jugador.
      </p>
    );
  }
  return <PlayerSlotGrid />;
}

function dashboardHeading(view: DashboardView, pane: PlayerPane): string {
  if (pane.status === "empty") {
    return "No hay jugadores";
  }

  switch (view) {
    case "equipo":
      return "Equipo";
    case "jugador":
      switch (pane.status) {
        case "selected":
          return pane.player.name;
        case "missing":
          return "Este jugador no está en el equipo";
        default: {
          const unreachable: never = pane;
          return unreachable;
        }
      }
    default: {
      const unreachable: never = view;
      return unreachable;
    }
  }
}

function EmptyRoster(): ReactElement {
  return (
    <div className="flex flex-col items-center justify-center border border-border-secondary border-dashed bg-bg-secondary/30 p-8 text-center">
      <p className="text-sm text-text-secondary">
        Añade un jugador para ver su dashboard.
      </p>
      <Button
        className="mt-4"
        render={
          <Link href="/players/new">
            <PlusIcon className="mr-1 size-4" weight="fill" />
            Añadir jugador
          </Link>
        }
        size="sm"
      />
    </div>
  );
}

function PlayerSlotGrid(): ReactElement {
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {PLAYER_SLOTS.map((slot) => (
        <li key={slot.id}>
          <article className="flex h-full min-h-36 flex-col gap-2 border border-border-secondary bg-bg-primary p-4">
            <h3 className="font-medium text-[11px] text-text-secondary uppercase tracking-wide">
              {slot.title}
            </h3>
            <p className="text-sm text-text-primary">{slot.question}</p>
            <p className="mt-auto text-sm text-text-secondary">
              Sin lectura todavía.
            </p>
          </article>
        </li>
      ))}
    </ul>
  );
}

export function DashboardScreen({
  players,
  query,
}: DashboardScreenProps): ReactElement {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const pane = resolvePlayerPane(players, query.playerId);
  const heading = dashboardHeading(query.view, pane);
  const previousId =
    pane.status === "selected"
      ? adjacentPlayerId(players, pane.player.id, -1)
      : null;
  const nextId =
    pane.status === "selected"
      ? adjacentPlayerId(players, pane.player.id, 1)
      : null;

  const go = (next: DashboardQuery): void => {
    const href = dashboardHref(next);
    startTransition(() => {
      router.push(href, { scroll: false });
    });
  };

  return (
    <div
      aria-busy={pending}
      className="mx-auto w-full max-w-5xl p-4 pt-0 pb-24 md:pb-4"
    >
      <Tabs
        className="gap-4"
        onValueChange={(value) => {
          if (!isDashboardView(value)) {
            return;
          }

          go({ view: value, playerId: query.playerId });
        }}
        value={query.view}
      >
        <div className="flex flex-col gap-3 border-border-secondary border-b pb-4">
          <TabsList
            aria-label="Vista del dashboard"
            className="grid w-full grid-cols-2 md:flex md:w-fit"
            variant="segmented"
          >
            <TabsTrigger value="equipo">Equipo</TabsTrigger>
            <TabsTrigger value="jugador">Jugador</TabsTrigger>
          </TabsList>

          {query.view === "jugador" && pane.status !== "empty" ? (
            <div className="flex w-full max-w-md items-center gap-2">
              <button
                aria-label="Jugador anterior"
                className="inline-flex size-10 shrink-0 items-center justify-center border border-border-secondary bg-bg-primary text-text-primary focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
                disabled={previousId === null || pending}
                onClick={() => {
                  if (previousId === null) {
                    return;
                  }

                  go({ view: "jugador", playerId: previousId });
                }}
                type="button"
              >
                <CaretLeftIcon className="size-4" weight="fill" />
              </button>
              <PlayerSwitcher
                onSelect={(playerId) => {
                  go({ view: "jugador", playerId });
                }}
                pending={pending}
                players={players}
                selectedId={pane.status === "selected" ? pane.player.id : null}
              />
              <button
                aria-label="Jugador siguiente"
                className="inline-flex size-10 shrink-0 items-center justify-center border border-border-secondary bg-bg-primary text-text-primary focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
                disabled={nextId === null || pending}
                onClick={() => {
                  if (nextId === null) {
                    return;
                  }

                  go({ view: "jugador", playerId: nextId });
                }}
                type="button"
              >
                <CaretRightIcon className="size-4" weight="fill" />
              </button>
            </div>
          ) : null}

          <div className="flex min-w-0 items-center gap-3">
            {query.view === "jugador" && pane.status === "selected" ? (
              <PlayerFace player={pane.player} size="md" />
            ) : null}
            <h2
              aria-live="polite"
              className="min-w-0 break-words font-semibold text-lg text-text-primary"
            >
              {heading}
            </h2>
          </div>
        </div>

        <TabsContent value="jugador">{renderPlayerPane(pane)}</TabsContent>

        <TabsContent value="equipo">
          {pane.status === "empty" ? (
            <EmptyRoster />
          ) : (
            <div className="flex flex-col items-center justify-center border border-border-secondary border-dashed bg-bg-secondary/30 p-8 text-center">
              <p className="max-w-md text-sm text-text-secondary">
                Aquí verás el equipo de un vistazo. Todavía no hay lecturas.
              </p>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
