import { database } from "@repo/database";
import {
  resolveAgeBandPolicy,
  resolveEffectiveAgeBandPolicy,
} from "@repo/database/age-band-policy";
import { injuryNotDeletedWhere } from "@repo/database/injury-visibility";
import {
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import {
  type PlayerReminderConsentState,
  resolveEffectiveReminderConsentPolicy,
} from "@repo/database/reminder-consent";
import {
  assertCanSendReminder,
  isAutomatedReminderDue,
  isObligationComplete,
  mayDeliverPlayerReminder,
  PLAYER_REMINDER_COPY,
  PushSetupError,
  type ReminderDispatchKind,
  sendPushToPlayer,
} from "@repo/push-notifications";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const LOOKBACK_MS = 15 * 60 * 1000;
const REMINDER_PLAYER_BATCH_SIZE = 100;

function findReminderPlayers(input: {
  playerIds: string[];
  sessionId: string;
  sessionDate: Date;
  dueKinds: ReminderDispatchKind[];
}) {
  return database.player.findMany({
    where: { id: { in: input.playerIds } },
    select: {
      id: true,
      dateOfBirth: true,
      ageBandOverride: true,
      reminderConsentState: true,
      team: {
        select: {
          timezone: true,
          ageBandPolicy: true,
          reminderConsentPolicy: true,
          club: { select: { ageBandPolicy: true } },
        },
      },
      subscriptions: { select: { id: true }, take: 1 },
      entries: {
        where: { date: input.sessionDate },
        take: 1,
        select: { preFilledAt: true, postFilledAt: true },
      },
      pushDispatches: {
        where: {
          teamSessionId: input.sessionId,
          kind: { in: input.dueKinds },
          origin: "AUTOMATED",
        },
        select: { kind: true },
      },
    },
  });
}

type ReminderPlayer = Awaited<ReturnType<typeof findReminderPlayers>>[number];

async function loadReminderPlayers(input: {
  playerIds: string[];
  sessionId: string;
  sessionDate: Date;
  exemptionDate: Date;
  dueKinds: ReminderDispatchKind[];
}) {
  const playersById = new Map<string, ReminderPlayer>();

  for (
    let offset = 0;
    offset < input.playerIds.length;
    offset += REMINDER_PLAYER_BATCH_SIZE
  ) {
    const playerIds = input.playerIds.slice(
      offset,
      offset + REMINDER_PLAYER_BATCH_SIZE
    );
    const injuries = await database.injury.findMany({
      where: {
        ...injuryNotDeletedWhere,
        playerId: { in: playerIds },
        startDate: { lte: input.exemptionDate },
        OR: [{ endDate: null }, { endDate: { gte: input.exemptionDate } }],
      },
      select: { playerId: true },
    });
    const injured = new Set(injuries.map(({ playerId }) => playerId));
    const eligibleIds = playerIds.filter((id) => !injured.has(id));
    if (eligibleIds.length === 0) {
      continue;
    }

    const players = await findReminderPlayers({
      playerIds: eligibleIds,
      sessionId: input.sessionId,
      sessionDate: input.sessionDate,
      dueKinds: input.dueKinds,
    });

    for (const player of players) {
      playersById.set(player.id, player);
    }
  }

  return playersById;
}

async function dispatchReminderForPlayers(input: {
  playerIds: string[];
  playersById: ReadonlyMap<string, ReminderPlayer>;
  teamSessionId: string;
  kind: ReminderDispatchKind;
  sessionTitle: string;
  timeZone: string;
  now: Date;
}) {
  let sent = 0;
  let uncertain = 0;
  const copy = PLAYER_REMINDER_COPY[input.kind];
  const payload = {
    title: copy.title,
    body: copy.body(input.sessionTitle),
    url: "/",
  };

  for (const playerId of input.playerIds) {
    const player = input.playersById.get(playerId);
    if (!player) {
      continue;
    }

    const entry = player.entries[0];
    const effectiveAgePolicy = resolveEffectiveAgeBandPolicy({
      teamPolicy: player.team.ageBandPolicy,
      clubPolicy: player.team.club.ageBandPolicy,
    });
    const resolvedAge = resolveAgeBandPolicy({
      policy: effectiveAgePolicy.policy,
      policySource: effectiveAgePolicy.source,
      dateOfBirth: player.dateOfBirth,
      ageBandOverride: player.ageBandOverride,
      teamTimezone: player.team.timezone,
      now: input.now,
    });
    const { policy: reminderConsentPolicy } =
      resolveEffectiveReminderConsentPolicy({
        teamPolicy: player.team.reminderConsentPolicy,
      });

    const gate = assertCanSendReminder({
      origin: "AUTOMATED",
      now: input.now,
      timeZone: input.timeZone,
      obligationComplete: isObligationComplete({
        kind: input.kind,
        preFilledAt: entry?.preFilledAt,
        postFilledAt: entry?.postFilledAt,
      }),
      hasOriginDispatch: player.pushDispatches.some(
        (dispatch) => dispatch.kind === input.kind
      ),
      mayDeliverByConsent: mayDeliverPlayerReminder({
        resolvedAge,
        reminderConsentPolicy,
        playerConsentState:
          player.reminderConsentState as PlayerReminderConsentState,
        hasActiveSubscription: player.subscriptions.length > 0,
      }),
    });

    if (!gate.ok) {
      continue;
    }

    const [claim] = await database.pushDispatch.createManyAndReturn({
      data: {
        teamSessionId: input.teamSessionId,
        playerId,
        kind: input.kind,
        origin: "AUTOMATED",
      },
      skipDuplicates: true,
      select: { id: true },
    });
    if (!claim) {
      continue;
    }

    const release = () =>
      database.pushDispatch.deleteMany({ where: { id: claim.id } });
    const result = await sendPushToPlayer(playerId, payload).catch(
      async (error: unknown) => {
        if (error instanceof PushSetupError) {
          await release();
        }
        throw error;
      }
    );
    // A provider can accept a request before the connection times out.
    if (result.sent === 0 && result.uncertain === 0) {
      await release();
    }
    sent += result.sent;
    uncertain += result.uncertain;
  }

  return { sent, uncertain };
}

export async function GET(request: Request): Promise<NextResponse> {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const sessions = await database.teamSession.findMany({
    where: {
      status: "SCHEDULED",
      startsAt: {
        lte: horizon,
      },
    },
    orderBy: {
      startsAt: "asc",
    },
    select: {
      id: true,
      title: true,
      startsAt: true,
      endsAt: true,
      timezone: true,
      appliesToAllPlayers: true,
      team: {
        select: {
          timezone: true,
          players: {
            where: { isArchived: false },
            select: { id: true },
          },
        },
      },
      playerLinks: {
        select: {
          playerId: true,
        },
      },
      preReminderMinutes: true,
      postReminderMinutes: true,
    },
  });

  let totalSent = 0;
  let totalUncertain = 0;

  for (const session of sessions) {
    const playerIds = session.appliesToAllPlayers
      ? session.team.players.map((player) => player.id)
      : session.playerLinks.map((playerLink) => playerLink.playerId);

    if (playerIds.length === 0) {
      continue;
    }

    const sessionTimeZone =
      session.timezone || session.team.timezone || "Europe/Madrid";
    const dueKinds: ReminderDispatchKind[] = [];
    if (
      session.preReminderMinutes != null &&
      isAutomatedReminderDue({
        configuredTarget: new Date(
          session.startsAt.getTime() - session.preReminderMinutes * 60 * 1000
        ),
        now,
        timeZone: sessionTimeZone,
        lookbackMs: LOOKBACK_MS,
      })
    ) {
      dueKinds.push("PRE_SESSION");
    }
    if (
      session.postReminderMinutes != null &&
      isAutomatedReminderDue({
        configuredTarget: new Date(
          session.endsAt.getTime() + session.postReminderMinutes * 60 * 1000
        ),
        now,
        timeZone: sessionTimeZone,
        lookbackMs: LOOKBACK_MS,
      })
    ) {
      dueKinds.push("POST_SESSION");
    }
    if (dueKinds.length === 0) {
      continue;
    }

    const teamTimeZone = session.team.timezone || "Europe/Madrid";
    const playersById = await loadReminderPlayers({
      playerIds,
      sessionId: session.id,
      sessionDate: civilDateToUtcMidnight(
        toCivilDateString(session.startsAt, sessionTimeZone)
      ),
      exemptionDate: civilDateToUtcMidnight(
        toCivilDateString(session.startsAt, teamTimeZone)
      ),
      dueKinds,
    });
    for (const kind of dueKinds) {
      const result = await dispatchReminderForPlayers({
        playerIds,
        playersById,
        teamSessionId: session.id,
        kind,
        sessionTitle: session.title,
        timeZone: sessionTimeZone,
        now,
      });
      totalSent += result.sent;
      totalUncertain += result.uncertain;
    }
  }

  return NextResponse.json({
    success: true,
    processedSessions: sessions.length,
    sent: totalSent,
    uncertain: totalUncertain,
  });
}
