export type DashboardView = "jugador" | "equipo";

export type DashboardPlayer = {
  readonly id: string;
  readonly name: string;
  readonly imageUrl: string | null;
};

export type DashboardQuery = {
  readonly view: DashboardView;
  readonly playerId: string | null;
};

export type PlayerPane =
  | { readonly status: "empty" }
  | { readonly status: "missing" }
  | {
      readonly status: "selected";
      readonly player: DashboardPlayer;
      readonly index: number;
    };

export const DASHBOARD_PATH = "/dashboard";

const DASHBOARD_VIEWS = ["jugador", "equipo"] as const;

export function isDashboardView(value: string): value is DashboardView {
  return (DASHBOARD_VIEWS as readonly string[]).includes(value);
}

function firstParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (Array.isArray(value)) {
    return firstParam(value[0]);
  }

  return null;
}

export function parseDashboardQuery(raw: {
  readonly vista?: string | string[];
  readonly jugador?: string | string[];
}): DashboardQuery {
  const vista = firstParam(raw.vista);
  const playerId = firstParam(raw.jugador);

  return {
    view: vista !== null && isDashboardView(vista) ? vista : "jugador",
    playerId,
  };
}

export function dashboardHref(query: DashboardQuery): string {
  const params = new URLSearchParams();

  if (query.view === "equipo") {
    params.set("vista", "equipo");
  }

  if (query.playerId) {
    params.set("jugador", query.playerId);
  }

  const search = params.toString();
  return search.length > 0 ? `${DASHBOARD_PATH}?${search}` : DASHBOARD_PATH;
}

export function defaultPlayerHref(
  players: readonly DashboardPlayer[]
): string | null {
  const first = players[0];
  if (!first) {
    return null;
  }

  return dashboardHref({ view: "jugador", playerId: first.id });
}

export function resolvePlayerPane(
  players: readonly DashboardPlayer[],
  playerId: string | null
): PlayerPane {
  if (players.length === 0) {
    return { status: "empty" };
  }

  if (playerId === null) {
    return { status: "missing" };
  }

  const index = players.findIndex((candidate) => candidate.id === playerId);
  const player = players[index];
  if (index < 0 || player === undefined) {
    return { status: "missing" };
  }

  return { status: "selected", player, index };
}

export function adjacentPlayerId(
  players: readonly DashboardPlayer[],
  playerId: string,
  direction: -1 | 1
): string | null {
  const index = players.findIndex((player) => player.id === playerId);
  if (index < 0) {
    return null;
  }

  return players[index + direction]?.id ?? null;
}
