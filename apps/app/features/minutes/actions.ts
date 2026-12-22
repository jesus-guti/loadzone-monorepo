"use server";

import { database } from "@repo/database";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  changeWindow,
  kickoffInstant,
  substitutionsUnchanged,
} from "@/features/minutes/changes-window";
import {
  FORMATIONS,
  type Formation,
  minutesPlayedByPlayer,
  REGULATION_END_MINUTE,
} from "@/features/minutes/derive";
import { substitutionError } from "@/features/minutes/lineup";
import { getCurrentStaffContext } from "@/lib/auth-context";

type ActionResult = { success: boolean; error?: string };

const sharedSchema = z.object({
  sessionId: z.string().min(1),
  sharedMinutes: z.number().int().min(1).max(300),
});

const lineupSchema = z.object({
  sessionId: z.string().min(1),
  formation: z.enum(FORMATIONS),
  starterIds: z.array(z.string().min(1)).length(11),
  benchIds: z.array(z.string().min(1)),
  substitutions: z
    .array(
      z.object({
        minute: z.number().int().min(1).max(REGULATION_END_MINUTE),
        playerOutId: z.string().min(1),
        playerInId: z.string().min(1).nullable(),
      })
    )
    .max(20),
});

async function sessionForStaff(sessionId: string) {
  const staff = await getCurrentStaffContext();
  if (!staff) {
    return { error: "No autorizado" as const, session: null, staff: null };
  }
  const session = await database.teamSession.findFirst({
    where: {
      id: sessionId,
      teamId: { in: staff.teams.map((team) => team.id) },
    },
    select: {
      id: true,
      teamId: true,
      type: true,
      status: true,
      startsAt: true,
      team: { select: { timezone: true } },
      lineup: {
        select: {
          substitutions: {
            select: { minute: true, playerOutId: true, playerInId: true },
          },
        },
      },
    },
  });
  if (!session || session.status === "CANCELLED") {
    return { error: "Sesión no encontrada" as const, session: null, staff };
  }
  return { error: null, session, staff };
}

export async function saveSharedMinutes(input: {
  sessionId: string;
  sharedMinutes: number;
}): Promise<ActionResult> {
  try {
    const parsed = sharedSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Minutos no válidos" };
    }
    const { error, session } = await sessionForStaff(parsed.data.sessionId);
    if (error || !session) {
      return { success: false, error: error ?? "Sesión no encontrada" };
    }
    if (session.type === "MATCH") {
      return { success: false, error: "Un partido no usa minutos compartidos" };
    }
    await database.teamSession.update({
      where: { id: session.id },
      data: { sharedMinutes: parsed.data.sharedMinutes },
    });
    revalidatePath("/");
    revalidatePath(`/sessions/${session.id}`);
    revalidatePath(`/sessions/${session.id}/minutos`);
    return { success: true };
  } catch (cause) {
    console.error("saveSharedMinutes", cause);
    return { success: false, error: "No se pudieron guardar los minutos" };
  }
}

export async function saveMatchLineup(
  input: z.infer<typeof lineupSchema>
): Promise<ActionResult> {
  try {
    const parsed = lineupSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Alineación no válida" };
    }
    const data = parsed.data;
    const ids = new Set([...data.starterIds, ...data.benchIds]);
    if (ids.size !== data.starterIds.length + data.benchIds.length) {
      return { success: false, error: "Un jugador no puede repetirse" };
    }
    const changeError = substitutionError(data);
    if (changeError) {
      return { success: false, error: changeError };
    }
    const { error, session } = await sessionForStaff(data.sessionId);
    if (error || !session) {
      return { success: false, error: error ?? "Sesión no encontrada" };
    }
    if (session.type !== "MATCH") {
      return { success: false, error: "Esta sesión no es un partido" };
    }
    const kickoff = changeWindow({
      startsAt: kickoffInstant(session.startsAt, session.team.timezone),
      timeZone: session.team.timezone,
      now: new Date(),
    });
    if (
      kickoff.status === "closed" &&
      !substitutionsUnchanged(
        session.lineup?.substitutions ?? [],
        data.substitutions
      )
    ) {
      return { success: false, error: kickoff.message };
    }
    const roster = await database.player.findMany({
      where: {
        teamId: session.teamId,
        isArchived: false,
        id: { in: [...ids] },
      },
      select: { id: true },
    });
    if (roster.length !== ids.size) {
      return { success: false, error: "Hay jugadores que no son del equipo" };
    }
    const played = minutesPlayedByPlayer({
      starterIds: data.starterIds,
      benchIds: data.benchIds,
      substitutions: data.substitutions,
    });
    const formation: Formation = data.formation;
    await database.$transaction(async (tx) => {
      const lineup = await tx.matchLineup.upsert({
        where: { teamSessionId: session.id },
        create: {
          teamSessionId: session.id,
          formation,
        },
        update: {
          formation,
        },
        include: { players: true, substitutions: true },
      });
      const previousPlayed = minutesPlayedByPlayer({
        starterIds: lineup.players
          .filter((player) => player.role === "STARTER")
          .map((player) => player.playerId),
        benchIds: lineup.players
          .filter((player) => player.role === "BENCH")
          .map((player) => player.playerId),
        substitutions: lineup.substitutions,
      });
      const removed = lineup.players.filter((p) => !ids.has(p.playerId));
      for (const { playerId } of removed) {
        // A manual value equal to the previous lineup minutes is indistinguishable.
        await tx.sessionAttendance.updateMany({
          where: {
            teamSessionId: session.id,
            playerId,
            minutesPlayed: previousPlayed[playerId] ?? 0,
          },
          data: { minutesPlayed: null },
        });
      }
      await tx.matchLineupPlayer.deleteMany({ where: { lineupId: lineup.id } });
      await tx.matchSubstitution.deleteMany({ where: { lineupId: lineup.id } });
      await tx.matchLineupPlayer.createMany({
        data: [
          ...data.starterIds.map((playerId, index) => ({
            lineupId: lineup.id,
            playerId,
            role: "STARTER" as const,
            sortOrder: index,
          })),
          ...data.benchIds.map((playerId, index) => ({
            lineupId: lineup.id,
            playerId,
            role: "BENCH" as const,
            sortOrder: index,
          })),
        ],
      });
      if (data.substitutions.length > 0) {
        await tx.matchSubstitution.createMany({
          data: data.substitutions.map((change) => ({
            lineupId: lineup.id,
            minute: change.minute,
            playerOutId: change.playerOutId,
            playerInId: change.playerInId,
          })),
        });
      }
      for (const playerId of ids) {
        const minutes = played[playerId] ?? 0;
        await tx.sessionAttendance.upsert({
          where: {
            teamSessionId_playerId: {
              teamSessionId: session.id,
              playerId,
            },
          },
          create: {
            teamSessionId: session.id,
            playerId,
            minutesPlayed: minutes,
            status: "PRESENT",
          },
          update: { minutesPlayed: minutes },
        });
      }
    });
    revalidatePath("/");
    revalidatePath(`/sessions/${session.id}`);
    revalidatePath(`/sessions/${session.id}/minutos`);
    return { success: true };
  } catch (cause) {
    console.error("saveMatchLineup", cause);
    return { success: false, error: "No se pudo guardar la alineación" };
  }
}
