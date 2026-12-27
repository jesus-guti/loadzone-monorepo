import { PlusIcon } from "@phosphor-icons/react/ssr";
import { database } from "@repo/database";
import { effectiveCurrentStreak } from "@repo/database/recoverable-streak";
import { Badge } from "@repo/design-system/components/badge";
import { Button } from "@repo/design-system/components/button";
import { StreakFireIcon } from "@repo/design-system/components/streak-fire-icon";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import { STREAK_FIRE_TONE } from "@repo/design-system/lib/streak-fire-tones";
import { resolveStorageUrl } from "@repo/storage/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/layouts/header";
import {
  ArchiveButton,
  CopyTokenButton,
  PlayerPhotoCell,
} from "@/features/players";
import { loadTotalMatchMinutes } from "@/features/players/load-total-match-minutes";
import { sortPlayersByMinutes } from "@/features/players/total-match-minutes";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Jugadores | LoadZone",
};

const STATUS_LABELS: Record<string, string> = {
  AVAILABLE: "Disponible",
  MODIFIED_TRAINING: "Entrenamiento modificado",
  INJURED: "Lesionado",
  ILL: "Enfermo",
  UNAVAILABLE: "No disponible",
};

const STATUS_VARIANTS: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  AVAILABLE: "default",
  MODIFIED_TRAINING: "secondary",
  INJURED: "destructive",
  ILL: "destructive",
  UNAVAILABLE: "outline",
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
    timeZone: staffContext.activeTeam.timezone || "Europe/Madrid",
  });
  const playersWithResolvedImages = sortPlayersByMinutes(
    players,
    minutesByPlayer
  ).map((player) => ({
    ...player,
    currentStreak: effectiveCurrentStreak({
      currentStreak: player.currentStreak,
      streakSeasonId: player.streakSeasonId,
      activeSeasonId: staffContext.activeSeason?.id ?? null,
    }),
    imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-14 pl-4 font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Foto
                </TableHead>
                <TableHead className="font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Nombre
                </TableHead>
                <TableHead className="font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Estado
                </TableHead>
                <TableHead className="text-right font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Minutos
                </TableHead>
                <TableHead className="pl-8 font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Racha
                </TableHead>
                <TableHead className="font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Último registro
                </TableHead>
                <TableHead className="text-right font-medium text-text-secondary text-xs uppercase tracking-wide">
                  Acciones
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {playersWithResolvedImages.map((player) => (
                <TableRow key={player.id}>
                  <TableCell className="pl-4">
                    <PlayerPhotoCell
                      imageUrl={player.imageUrl}
                      playerId={player.id}
                      playerName={player.name}
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      className="font-medium text-text-primary hover:underline"
                      href={`/players/${player.id}`}
                    >
                      {player.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[player.status]}>
                      {STATUS_LABELS[player.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-sm text-text-primary tabular-nums">
                    {minutesByPlayer[player.id]}
                  </TableCell>
                  <TableCell className="pl-8">
                    {player.currentStreak > 0 && (
                      <span className="flex items-center gap-1 text-sm">
                        <StreakFireIcon
                          backColor={STREAK_FIRE_TONE.back}
                          className="size-3"
                          frontColor={STREAK_FIRE_TONE.front}
                        />
                        {player.currentStreak}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-text-secondary">
                    {player.entries[0]
                      ? new Date(player.entries[0].date).toLocaleDateString(
                          "es-ES"
                        )
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <CopyTokenButton token={player.token} />
                      <Button
                        render={
                          <Link href={`/players/${player.id}/edit`}>
                            Editar
                          </Link>
                        }
                        size="sm"
                        variant="ghost"
                      />
                      <ArchiveButton
                        playerId={player.id}
                        playerName={player.name}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </>
  );
};

export default PlayersPage;
