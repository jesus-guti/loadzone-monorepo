import { database } from "@repo/database";
import {
  resolveAgeBandPolicy,
  resolveEffectiveAgeBandPolicy,
} from "@repo/database/age-band-policy";
import {
  consentStateAfterOptOut,
  resolveEffectiveReminderConsentPolicy,
  resolvePushConsent,
} from "@repo/database/reminder-consent";
import { unsubscribePush } from "@repo/push-notifications";
import { NextResponse } from "next/server";
import { z } from "zod";

const unsubscribeSchema = z.object({
  token: z.string().min(1),
  endpoint: z.string().url(),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    const parsed = unsubscribeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid unsubscribe data" },
        { status: 400 }
      );
    }

    return await database.$transaction(
      async (tx) => {
        const player = await tx.player.findUnique({
          where: { token: parsed.data.token, isArchived: false },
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
                club: {
                  select: { ageBandPolicy: true },
                },
              },
            },
          },
        });

        if (!player) {
          return NextResponse.json(
            { error: "Player not found" },
            { status: 404 }
          );
        }

        const { endpoint } = parsed.data;
        const deleted = await unsubscribePush(tx, {
          playerId: player.id,
          endpoint,
        });
        if (!deleted) {
          const subscription = await tx.pushSubscription.findUnique({
            where: { endpoint },
            select: { playerId: true },
          });

          if (subscription && subscription.playerId !== player.id) {
            return NextResponse.json(
              { error: "Subscription not found" },
              { status: 404 }
            );
          }
        }

        const effectiveAge = resolveEffectiveAgeBandPolicy({
          teamPolicy: player.team.ageBandPolicy,
          clubPolicy: player.team.club.ageBandPolicy,
        });
        const resolvedAge = resolveAgeBandPolicy({
          policy: effectiveAge.policy,
          policySource: effectiveAge.source,
          dateOfBirth: player.dateOfBirth,
          ageBandOverride: player.ageBandOverride,
          teamTimezone: player.team.timezone,
        });
        const { policy: reminderPolicy } =
          resolveEffectiveReminderConsentPolicy({
            teamPolicy: player.team.reminderConsentPolicy,
          });
        const consent = resolvePushConsent({
          resolvedAge,
          reminderConsentPolicy: reminderPolicy,
          playerConsentState: player.reminderConsentState,
          hasActiveSubscription: deleted > 0,
        });

        // A missing endpoint cannot establish that a guardian previously consented.
        const nextState =
          !deleted && consent.mode === "GUARDIAN_CONSENTS"
            ? player.reminderConsentState
            : consentStateAfterOptOut(
                player.reminderConsentState,
                consent.mode
              );
        if (nextState !== player.reminderConsentState) {
          await tx.player.update({
            where: {
              id: player.id,
              isArchived: false,
              reminderConsentState: player.reminderConsentState,
            },
            data: { reminderConsentState: nextState },
          });
        }

        return NextResponse.json({ success: true });
      },
      { isolationLevel: "Serializable" }
    );
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
