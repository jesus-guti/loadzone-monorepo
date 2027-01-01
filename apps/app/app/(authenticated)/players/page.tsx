import { PlusIcon } from "@phosphor-icons/react/ssr";
import { database } from "@repo/database";
import { effectiveCurrentStreak } from "@repo/database/recoverable-streak";
import { Button } from "@repo/design-system/components/button";
import { resolveStorageUrl } from "@repo/storage/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/layouts/header";
import { PlayersTable } from "@/features/players";
import { loadTotalMatchMinutes } from "@/features/players/load-total-match-minutes";
import { sortPlayersByMinutes } from "@/features/players/total-match-minutes";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

export const metadata: Metadata = {
  title: "Jugadores | LoadZone",
};

const PlayersPage = async () => {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }

  const players = await database.player.findMany({
    where: { teamId: staffContext.activeTeam.id, isArchived: false },
    select: {
      id: true,
      imageUrl: true,
      name: true,
      token: true,
      status: true,
      currentStreak: true,
      streakSeasonId: true,
      entries: {
        orderBy: { date: "desc" },
        take: 1,
        select: { date: true },
      },
    },
    orderBy: { name: "asc" },
  });
  const minutesByPlayer = await loadTotalMatchMinutes({
    teamId: staffContext.activeTeam.id,
    playerIds: players.map((player) => player.id),
    season: staffContext.activeSeason,
    timeZone: resolveTeamTimeZone(staffContext.activeTeam.timezone),
  });
  const rows = sortPlayersByMinutes(players, minutesByPlayer).map((player) => ({
    id: player.id,
    name: player.name,
    imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
    token: player.token,
    status: player.status,
    minutes: minutesByPlayer[player.id] ?? 0,
    currentStreak: effectiveCurrentStreak({
      currentStreak: player.currentStreak,
      streakSeasonId: player.streakSeasonId,
      activeSeasonId: staffContext.activeSeason?.id ?? null,
    }),
    lastEntryDate: player.entries[0]?.date.toISOString() ?? null,
  }));

  return (
    <>
      <Header page="Jugadores" pages={["LoadZone"]}>
        <div className="px-4">
          <Button
            render={
              <Link href="/players/new">
                <PlusIcon className="mr-1 size-4" />
                Añadir jugador
              </Link>
            }
            size="sm"
          />
        </div>
      </Header>

      <div className="p-4 pt-0">
        {players.length === 0 ? (
          <div className="flex flex-col items-center justify-center border border-border-secondary border-dashed bg-bg-secondary/30 p-12 text-center">
            <h3 className="font-semibold text-lg text-text-primary">
              No hay jugadores
            </h3>
            <p className="mt-1 text-sm text-text-secondary">
              Añade tu primer jugador para ver wellness y enlaces de check-in.
            </p>
            <Button
              className="mt-4"
              render={
                <Link href="/players/new">
                  <PlusIcon className="mr-1 size-4" />
                  Añadir jugador
                </Link>
              }
              size="sm"
            />
          </div>
        ) : (
          <PlayersTable players={rows} />
        )}
      </div>
    </>
  );
};

export default PlayersPage;
