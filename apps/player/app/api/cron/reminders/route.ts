import { database } from "@repo/database";
import { injuryNotDeletedWhere } from "@repo/database/injury-visibility";
import {
  civilDateToUtcMidnight,
  resolveDayObligations,
  resolveTeamFillMoments,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import {
  mayDeliverPush,
  playerPushConsentSelect,
  resolvePlayerPushConsent,
} from "@repo/database/reminder-consent";
import { resolveTeamTimeZone } from "@repo/database/team-time";
import {
  assertCanSendReminder,
  isAutomatedReminderDue,
  isObligationComplete,
  PLAYER_REMINDER_COPY,
  type ReminderDispatchKind,
  readVapid,
  secondsUntilQuietHours,
  sendPush,
  type Vapid,
} from "@repo/push-notifications";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const REMINDER_PLAYER_BATCH_SIZE = 100;
const HOUR_MS = 60 * 60 * 1000;
const SESSION_HORIZON_MS = 24 * HOUR_MS;
const SESSION_LOOKBACK_MS = 50 * HOUR_MS;

function findReminderPlayers(input: {
  playerIds: string[];
  sessionId: string;
  sessionDate: Date;
  exemptionDate: Date;
  dueKinds: ReminderDispatchKind[];
}) {
  return database.player.findMany({
    where: { id: { in: input.playerIds }, isArchived: false },
    select: {
      id: true,
      token: true,
      ...playerPushConsentSelect,
      subscriptions: { select: { id: true }, take: 1 },
      excusedAbsences: {
        where: { date: input.exemptionDate },
        select: { id: true },
      },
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

function findCurrentDevices(
  player: Pick<ReminderPlayer, "id" | "reminderConsentState">
) {
  return database.pushSubscription.findMany({
    where: {
      playerId: player.id,
      player: {
        isArchived: false,
        reminderConsentState: player.reminderConsentState,
      },
    },
    select: {
      id: true,
      endpoint: true,
      p256dh: true,
      auth: true,
      createdAt: true,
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
      exemptionDate: input.exemptionDate,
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
  sessionDay: string;
  timeZone: string;
  vapid: Vapid;
}) {
  const totals = { sent: 0, failed: 0, uncertain: 0, expired: 0 };
  const copy = PLAYER_REMINDER_COPY[input.kind];

  for (const playerId of input.playerIds) {
    const player = input.playersById.get(playerId);
    if (!player || player.excusedAbsences.length > 0) {
      continue;
    }

    const now = new Date();
    const entry = player.entries[0];
    const gate = assertCanSendReminder({
      origin: "AUTOMATED",
      now,
      timeZone: input.timeZone,
      obligationComplete: isObligationComplete({
        kind: input.kind,
        preFilledAt: entry?.preFilledAt,
        postFilledAt: entry?.postFilledAt,
      }),
      hasOriginDispatch: player.pushDispatches.some(
        (dispatch) => dispatch.kind === input.kind
      ),
      mayDeliverByConsent:
        player.subscriptions.length > 0 &&
        mayDeliverPush(resolvePlayerPushConsent(player, now)),
    });

    if (!gate.ok) {
      continue;
    }

    const subscriptions = await findCurrentDevices(player);
    if (subscriptions.length === 0) {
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

    const result = await sendPush({
      vapid: input.vapid,
      subscriptions,
      message: {
        title: copy.title,
        body: copy.body(input.sessionTitle),
        url: `/${player.token}?date=${input.sessionDay}`,
        ttlSeconds: secondsUntilQuietHours(now, input.timeZone),
      },
    });
    // A provider can accept a request before the connection times out.
    if (result.sent === 0 && result.uncertain === 0) {
      await database.pushDispatch.deleteMany({ where: { id: claim.id } });
    }
    totals.sent += result.sent;
    totals.failed += result.failed;
    totals.uncertain += result.uncertain;
    totals.expired += result.expired;
  }

  return totals;
}

export async function GET(request: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ status: "disabled" });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const vapid = readVapid();
  if (!vapid) {
    return NextResponse.json({ status: "disabled" });
  }

  const now = new Date();

  const sessions = await database.teamSession.findMany({
    where: {
      status: "SCHEDULED",
      startsAt: {
        lte: new Date(now.getTime() + SESSION_HORIZON_MS),
      },
      endsAt: {
        gte: new Date(now.getTime() - SESSION_LOOKBACK_MS),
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
          checkInQuestionnaire: {
            select: {
              liveVersion: { select: { items: { select: { form: true } } } },
            },
          },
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
      formAssignments: {
        where: { isActive: true },
        select: { fillMoment: true },
      },
    },
  });

  const totals = { sent: 0, failed: 0, uncertain: 0, expired: 0 };

  for (const session of sessions) {
    const playerIds = session.appliesToAllPlayers
      ? session.team.players.map((player) => player.id)
      : session.playerLinks.map((playerLink) => playerLink.playerId);

    if (playerIds.length === 0) {
      continue;
    }

    const sessionTimeZone = resolveTeamTimeZone(
      session.timezone || session.team.timezone
    );
    const dueKinds: ReminderDispatchKind[] = [];
    const obligations = resolveDayObligations(
      [session.formAssignments.map((assignment) => assignment.fillMoment)],
      resolveTeamFillMoments(
        session.team.checkInQuestionnaire?.liveVersion?.items
      )
    );
    if (
      obligations.requirePre &&
      session.preReminderMinutes != null &&
      isAutomatedReminderDue({
        configuredTarget: new Date(
          session.startsAt.getTime() - session.preReminderMinutes * 60 * 1000
        ),
        now,
        timeZone: sessionTimeZone,
      })
    ) {
      dueKinds.push("PRE_SESSION");
    }
    if (
      obligations.requirePost &&
      session.postReminderMinutes != null &&
      isAutomatedReminderDue({
        configuredTarget: new Date(
          session.endsAt.getTime() + session.postReminderMinutes * 60 * 1000
        ),
        now,
        timeZone: sessionTimeZone,
      })
    ) {
      dueKinds.push("POST_SESSION");
    }
    if (dueKinds.length === 0) {
      continue;
    }

    const sessionDay = toCivilDateString(session.startsAt, sessionTimeZone);
    const teamTimeZone = resolveTeamTimeZone(session.team.timezone);
    const playersById = await loadReminderPlayers({
      playerIds,
      sessionId: session.id,
      sessionDate: civilDateToUtcMidnight(sessionDay),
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
        sessionDay,
        timeZone: sessionTimeZone,
        vapid,
      });
      totals.sent += result.sent;
      totals.failed += result.failed;
      totals.uncertain += result.uncertain;
      totals.expired += result.expired;
    }
  }

  return NextResponse.json({
    success: true,
    processedSessions: sessions.length,
    ...totals,
  });
}
