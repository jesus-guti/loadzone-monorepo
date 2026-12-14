"use client";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@repo/design-system/components/combobox";
import type { ReactElement } from "react";
import { useMemo } from "react";
import type { DashboardPlayer } from "./dashboard-state";

type PlayerSwitcherProps = {
  readonly players: readonly DashboardPlayer[];
  readonly selectedId: string | null;
  readonly pending: boolean;
  readonly onSelect: (playerId: string) => void;
};

function isDashboardPlayer(value: unknown): value is DashboardPlayer {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "imageUrl" in value &&
    (value.imageUrl === null || typeof value.imageUrl === "string")
  );
}

const WHITESPACE_RE = /\s+/;

export function playerInitials(name: string): string {
  const initials = name
    .trim()
    .split(WHITESPACE_RE)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return initials.length > 0 ? initials : "?";
}

export function PlayerFace({
  player,
  size,
}: {
  readonly player: DashboardPlayer;
  readonly size: "sm" | "md";
}): ReactElement {
  const dimension = size === "md" ? "size-8" : "size-6";

  return (
    <Avatar className={`${dimension} border border-border-secondary`}>
      {player.imageUrl ? (
        <AvatarImage alt="" className="object-cover" src={player.imageUrl} />
      ) : null}
      <AvatarFallback className="bg-bg-secondary font-medium text-[11px] text-text-primary">
        {playerInitials(player.name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function PlayerSwitcher({
  players,
  selectedId,
  pending,
  onSelect,
}: PlayerSwitcherProps): ReactElement {
  const items = useMemo(() => [...players], [players]);
  const selected = items.find((player) => player.id === selectedId) ?? null;

  return (
    <Combobox
      disabled={pending}
      isItemEqualToValue={(item, value) => item.id === value.id}
      items={items}
      itemToStringLabel={(item) => item.name}
      onValueChange={(next) => {
        if (!isDashboardPlayer(next) || next.id === selectedId) {
          return;
        }

        onSelect(next.id);
      }}
      value={selected}
    >
      <ComboboxTrigger
        aria-label="Elegir jugador"
        className="inline-flex h-10 min-w-0 flex-1 items-center justify-start gap-2 border border-border-secondary bg-bg-primary px-2 text-left text-sm text-text-primary"
        disabled={pending}
      >
        {selected ? <PlayerFace player={selected} size="sm" /> : null}
        <span className="min-w-0 flex-1 truncate">
          {selected?.name ?? "Elegir jugador"}
        </span>
      </ComboboxTrigger>
      <ComboboxContent className="min-w-72">
        <ComboboxInput
          aria-label="Buscar jugador"
          placeholder="Buscar jugador"
          showTrigger={false}
        />
        <ComboboxEmpty>Ningún jugador coincide.</ComboboxEmpty>
        <ComboboxList>
          {(player: DashboardPlayer) => (
            <ComboboxItem key={player.id} value={player}>
              <PlayerFace player={player} size="sm" />
              <span className="truncate">{player.name}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
