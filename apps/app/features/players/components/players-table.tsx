"use client";

import type { PlayerStatus } from "@repo/database";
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
import Link from "next/link";
import type { ComponentProps } from "react";
import { SortableTableHead, useSortedRows } from "@/components/sortable-table";
import { ArchiveButton } from "./archive-button";
import { CopyTokenButton } from "./copy-token-button";
import { PlayerPhotoCell } from "./player-photo-cell";

export type PlayersTableRow = {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly token: string;
  readonly status: PlayerStatus;
  readonly minutes: number;
  readonly currentStreak: number;
  readonly lastEntryDate: string | null;
};

const STATUS_LABELS: Record<PlayerStatus, string> = {
  AVAILABLE: "Disponible",
  MODIFIED_TRAINING: "Entrenamiento modificado",
  INJURED: "Lesionado",
  ILL: "Enfermo",
  UNAVAILABLE: "No disponible",
};

const STATUS_VARIANTS: Record<
  PlayerStatus,
  ComponentProps<typeof Badge>["variant"]
> = {
  AVAILABLE: "default",
  MODIFIED_TRAINING: "secondary",
  INJURED: "destructive",
  ILL: "destructive",
  UNAVAILABLE: "outline",
};

const SORT_VALUES = {
  name: (player: PlayersTableRow) => player.name,
  status: (player: PlayersTableRow) => STATUS_LABELS[player.status],
  minutes: (player: PlayersTableRow) => player.minutes,
  streak: (player: PlayersTableRow) =>
    player.currentStreak > 0 ? player.currentStreak : null,
  lastEntry: (player: PlayersTableRow) => player.lastEntryDate,
};

export function PlayersTable({
  players,
}: {
  readonly players: readonly PlayersTableRow[];
}) {
  const { rows, sortProps } = useSortedRows(
    players,
    (player, key: keyof typeof SORT_VALUES) => SORT_VALUES[key](player)
  );

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-14 pl-4 normal-case">Foto</TableHead>
          <SortableTableHead {...sortProps("name")}>Nombre</SortableTableHead>
          <SortableTableHead {...sortProps("status")}>Estado</SortableTableHead>
          <SortableTableHead className="text-right" {...sortProps("minutes")}>
            Minutos
          </SortableTableHead>
          <SortableTableHead className="pl-8" {...sortProps("streak")}>
            Racha
          </SortableTableHead>
          <SortableTableHead {...sortProps("lastEntry")}>
            Último registro
          </SortableTableHead>
          <TableHead className="text-right normal-case">Acciones</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((player) => (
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
              {player.minutes}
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
              {player.lastEntryDate
                ? new Date(player.lastEntryDate).toLocaleDateString("es-ES", {
                    timeZone: "UTC",
                  })
                : "—"}
            </TableCell>
            <TableCell className="text-right">
              <div className="flex items-center justify-end gap-1">
                <CopyTokenButton token={player.token} />
                <Button
                  render={
                    <Link href={`/players/${player.id}/edit`}>Editar</Link>
                  }
                  size="sm"
                  variant="ghost"
                />
                <ArchiveButton playerId={player.id} playerName={player.name} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
