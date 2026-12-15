import { database } from "@repo/database";
import { resolveStorageUrl } from "@repo/storage/shared";
import { kickoffInstant } from "@/features/minutes/changes-window";
import {
  type Formation,
  matchLineupStart,
  type SubstitutionInput,
} from "@/features/minutes/derive";
import { previousLineup } from "@/features/minutes/previous-lineup";

type LineupPlayer = {
  readonly playerId: string;
  readonly role: "STARTER" | "BENCH";
  readonly sortOrder: number;
};

export type LineupSessionSlice = {
  readonly id: string;
  readonly type: "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";
  readonly startsAt: Date;
  readonly sharedMinutes: number | null;
  readonly teamId: string;
  readonly lineup: {
    readonly formation: Formation;
    readonly players: readonly LineupPlayer[];
    readonly substitutions: readonly {
      readonly minute: number;
      readonly playerOutId: string;
      readonly playerInId: string | null;
    }[];
  } | null;
};

export type LineupEditorState = {
  readonly sessionId: string;
  readonly isMatch: boolean;
  readonly sharedMinutes: number | null;
  readonly players: readonly {
    readonly id: string;
    readonly name: string;
    readonly imageUrl: string | null;
  }[];
  readonly initialFormation: Formation;
  readonly initialStarters: readonly string[];
  readonly initialBench: readonly string[];
  readonly initialSubs: readonly SubstitutionInput[];
  readonly startsAt: string;
  readonly timeZone: string;
};

/** Players and the opening lineup for the minutes editor. */
export async function loadLineupEditorState(
  session: LineupSessionSlice,
  teamDefault: Formation,
  timeZone: string
): Promise<LineupEditorState> {
  const savedIds =
    session.lineup?.players.map((player) => player.playerId) ?? [];
  // Archived players of a saved lineup stay listed so it is shown whole.
  const players = await database.player.findMany({
    where: {
      teamId: session.teamId,
      OR: [{ isArchived: false }, { id: { in: savedIds } }],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, imageUrl: true },
  });
  const previous =
    session.type === "MATCH" && !session.lineup
      ? await previousLineup(session.teamId, session.startsAt)
      : null;
  const start = matchLineupStart({
    saved: session.lineup,
    previous,
    teamDefault,
    activePlayerIds: new Set(players.map((player) => player.id)),
  });
  return {
    sessionId: session.id,
    isMatch: session.type === "MATCH",
    sharedMinutes: session.sharedMinutes,
    players: players.map((player) => ({
      id: player.id,
      name: player.name,
      imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
    })),
    initialFormation: start.formation,
    initialStarters: start.starterIds,
    initialBench: start.benchIds,
    initialSubs: (session.lineup?.substitutions ?? []).map((change) => ({
      minute: change.minute,
      playerOutId: change.playerOutId,
      playerInId: change.playerInId,
    })),
    startsAt: kickoffInstant(session.startsAt, timeZone).toISOString(),
    timeZone: timeZone.trim() || "Europe/Madrid",
  };
}
