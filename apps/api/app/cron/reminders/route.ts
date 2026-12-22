import { database } from "@repo/database";
import {
  resolveAgeBandPolicy,
  resolveEffectiveAgeBandPolicy,
} from "@repo/database/age-band-policy";
import { mapInjuryRowsToIntervals } from "@repo/database/injury-status";
import {
  type InjuryInterval,
  shouldSkipWellnessReminderForInjury,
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

async function loadInjuryIntervalsByPlayerId(
  playerIds: string[]
): Promise<Map<string, InjuryInterval[]>> {
  const intervalsByPlayerId = new Map<string, InjuryInterval[]>();
  if (playerIds.length === 0) {
    return intervalsByPlayerId;
  }

  const injuries = await database.injury.findMany({
    where: { playerId: { in: playerIds }, deletedAt: null },
    select: {
      playerId: true,
      startDate: true,
      endDate: true,
    },
  });

  for (const injury of injuries) {
    const mapped = mapInjuryRowsToIntervals([injury]);
    const existing = intervalsByPlayerId.get(injury.playerId) ?? [];
    intervalsByPlayerId.set(injury.playerId, [...existing, ...mapped]);
  }

  return intervalsByPlayerId;
}

async function dispatchReminderForPlayers(input: {
  playerIds: string[];
  teamSessionId: string;
  kind: ReminderDispatchKind;
  sessionTitle: string;
  timeZone: string;
  /** Team.timezone civil day D for injury exemption (JES-32 / JES-53). */
  exemptionCivilDay: string;
  injuryIntervalsByPlayerId: ReadonlyMap<string, InjuryInterval[]>;
  now: Date;
  sessionDate: Date;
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
    const intervals = input.injuryIntervalsByPlayerId.get(playerId) ?? [];
    if (
      shouldSkipWellnessReminderForInjury({
        injuryIntervals: intervals,
        civilDayIso: input.exemptionCivilDay,
      })
    ) {
      continue;
    }

    const player = await database.player.findUnique({
      where: { id: playerId },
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
          select: {
            preFilledAt: true,
            postFilledAt: true,
          },
        },
        pushDispatches: {
          where: {
            teamSessionId: input.teamSessionId,
            kind: input.kind,
            origin: "AUTOMATED",
          },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!player) {
      continue;
    }

    const timeZone = input.timeZone || player.team.timezone || "Europe/Madrid";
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
      timeZone,
      obligationComplete: isObligationComplete({
        kind: input.kind,
        preFilledAt: entry?.preFilledAt,
        postFilledAt: entry?.postFilledAt,
      }),
      hasOriginDispatch: player.pushDispatches.length > 0,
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

function sessionCalendarDate(startsAt: Date, timeZone: string): Date {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const ymd = formatter.format(startsAt);
  return new Date(`${ymd}T00:00:00.000Z`);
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
    const teamTimeZone = session.team.timezone || "Europe/Madrid";
    const sessionDate = sessionCalendarDate(session.startsAt, sessionTimeZone);
    // Exemption clock is Team.timezone (JES-32), even when session TZ drives timing.
    const exemptionCivilDay = toCivilDateString(session.startsAt, teamTimeZone);
    const injuryIntervalsByPlayerId =
      await loadInjuryIntervalsByPlayerId(playerIds);

    if (session.preReminderMinutes != null) {
      const preTarget = new Date(
        session.startsAt.getTime() - session.preReminderMinutes * 60 * 1000
      );

      if (
        isAutomatedReminderDue({
          configuredTarget: preTarget,
          now,
          timeZone: sessionTimeZone,
          lookbackMs: LOOKBACK_MS,
        })
      ) {
        const result = await dispatchReminderForPlayers({
          playerIds,
          teamSessionId: session.id,
          kind: "PRE_SESSION",
          sessionTitle: session.title,
          timeZone: sessionTimeZone,
          exemptionCivilDay,
          injuryIntervalsByPlayerId,
          now,
          sessionDate,
        });
        totalSent += result.sent;
        totalUncertain += result.uncertain;
      }
    }

    if (session.postReminderMinutes != null) {
      const postTarget = new Date(
        session.endsAt.getTime() + session.postReminderMinutes * 60 * 1000
      );

      if (
        isAutomatedReminderDue({
          configuredTarget: postTarget,
          now,
          timeZone: sessionTimeZone,
          lookbackMs: LOOKBACK_MS,
        })
      ) {
        const result = await dispatchReminderForPlayers({
          playerIds,
          teamSessionId: session.id,
          kind: "POST_SESSION",
          sessionTitle: session.title,
          timeZone: sessionTimeZone,
          exemptionCivilDay,
          injuryIntervalsByPlayerId,
          now,
          sessionDate,
        });
        totalSent += result.sent;
        totalUncertain += result.uncertain;
      }
    }
  }

  return NextResponse.json({
    success: true,
    processedSessions: sessions.length,
    sent: totalSent,
    uncertain: totalUncertain,
  });
}
