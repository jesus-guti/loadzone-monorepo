import { database } from "@repo/database";
import {
  resolveAgeBandPolicy,
  resolveEffectiveAgeBandPolicy,
} from "@repo/database/age-band-policy";
import {
  ensureLiveQuestionnaireVersion,
  loadQuestionnaireVersion,
} from "@repo/database/check-in-questionnaire-store";
import { testListLabel } from "@repo/database/physical-tests";
import { recomputeAndPersistPlayerStreak } from "@repo/database/recompute-player-streak";
import {
  effectiveCurrentStreak,
  graceNoteCopy,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import {
  type PlayerReminderConsentState,
  resolveEffectiveReminderConsentPolicy,
  resolvePushConsent,
} from "@repo/database/reminder-consent";
import { cromoMediaUrl } from "@repo/streak-cromo/model";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { env } from "@/env";
import { playerAuthOptions, signedInPlayerToken } from "@/lib/player-auth";
import { SignOutButton } from "../components/google-access-button";
import { GoogleNotice } from "./components/google-notice";
import { SessionPage } from "./components/session-page";
import { toPlayerFormTemplate } from "./lib/check-in-template";
import {
  type ProjectRachaWeekResult,
  projectRachaWeek,
  rachaWeekQueryWindow,
} from "./lib/racha-week";
import { PrototypeCheckinLab } from "./prototype-dd-05";
import {
  isPrototypeLabToken,
  parseBand,
  parseVariant,
} from "./prototype-dd-05/constants";

type PageProperties = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{
    date?: string;
    variant?: string;
    band?: string;
  }>;
};

async function loadRachaWeek(
  teamId: string,
  rawTimezone: string
): Promise<ProjectRachaWeekResult> {
  const timeZone = rawTimezone || "Europe/Madrid";
  const asOf = new Date();
  const window = rachaWeekQueryWindow(asOf, timeZone);
  const sessions = await database.teamSession.findMany({
    where: {
      teamId,
      startsAt: { gte: window.gte, lt: window.lt },
    },
    select: { startsAt: true, status: true },
  });

  return projectRachaWeek({ sessions, timeZone, asOf });
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function resolveSelectedDate(
  rawDate: string | undefined,
  fallbackIso: string
): { iso: string; value: Date } {
  const iso = rawDate && ISO_DATE_PATTERN.test(rawDate) ? rawDate : fallbackIso;
  return { iso, value: new Date(`${iso}T00:00:00.000Z`) };
}

const PlayerPage = async ({ params, searchParams }: PageProperties) => {
  const { token } = await params;
  const resolvedSearch = await searchParams;
  const { date, variant: variantRaw, band: bandRaw } = resolvedSearch;
  const variant = parseVariant(variantRaw);

  // PROTOTYPE lab: ?variant= swaps the subtree; production SessionPage untouched otherwise.
  if (variant) {
    const band = parseBand(bandRaw);
    return (
      <Suspense
        fallback={
          <div className="flex min-h-[100dvh] items-center justify-center text-sm text-text-secondary">
            Cargando prototipo…
          </div>
        }
      >
        <PrototypeCheckinLab
          initialBand={band}
          initialVariant={variant}
          token={token}
        />
      </Suspense>
    );
  }

  if (isPrototypeLabToken(token)) {
    return (
      <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center gap-4 px-5 text-text-primary">
        <p className="font-bold text-[10px] text-premium uppercase tracking-[0.18em]">
          PROTOTIPO · DD-05
        </p>
        <h1 className="font-semibold text-2xl">Lab de check-in</h1>
        <p className="text-sm text-text-secondary">
          Añade{" "}
          <code className="rounded bg-bg-tertiary px-1.5 py-0.5 text-xs">
            ?variant=A&amp;band=assisted
          </code>{" "}
          para abrir el prototipo. Sin ese parámetro no se sustituye el check-in
          de producción.
        </p>
        <ul className="space-y-2 text-sm text-text-secondary">
          <li>
            <a className="underline" href={`/${token}?variant=A&band=assisted`}>
              Variante A · Focus · Asistida
            </a>
          </li>
          <li>
            <a className="underline" href={`/${token}?variant=B&band=guided`}>
              Variante B · Timeline · Guiada
            </a>
          </li>
          <li>
            <a
              className="underline"
              href={`/${token}?variant=C&band=independent`}
            >
              Variante C · Reward · Independiente
            </a>
          </li>
        </ul>
      </div>
    );
  }

  const player = await database.player.findUnique({
    where: { token, isArchived: false },
    select: {
      id: true,
      name: true,
      imageUrl: true,
      currentStreak: true,
      streakSeasonId: true,
      teamId: true,
      dateOfBirth: true,
      ageBandOverride: true,
      playingPosition: true,
      shirtNumber: true,
      reminderConsentState: true,
      team: {
        select: {
          name: true,
          timezone: true,
          ageBandPolicy: true,
          reminderConsentPolicy: true,
          club: {
            select: {
              ageBandPolicy: true,
              logoUrl: true,
            },
          },
        },
      },
    },
  });

  if (!player) {
    notFound();
  }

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
  });
  const { policy: reminderConsentPolicy } =
    resolveEffectiveReminderConsentPolicy({
      teamPolicy: player.team.reminderConsentPolicy,
    });
  const subscriptionCount = await database.pushSubscription.count({
    where: { playerId: player.id },
  });
  const pushConsent = resolvePushConsent({
    resolvedAge,
    reminderConsentPolicy,
    playerConsentState:
      player.reminderConsentState as PlayerReminderConsentState,
    hasActiveSubscription: subscriptionCount > 0,
  });
  const timeZone = player.team.timezone || "Europe/Madrid";
  const todayCivil = toCivilDateString(new Date(), timeZone);
  const streakWrite = await recomputeAndPersistPlayerStreak(
    database,
    player.id
  );
  const activeSeasonId = streakWrite?.seasonId ?? null;
  const displayStreak = effectiveCurrentStreak({
    currentStreak: streakWrite?.currentStreak ?? player.currentStreak,
    streakSeasonId: streakWrite?.seasonId ?? player.streakSeasonId,
    activeSeasonId,
  });
  const openGraceDate = streakWrite?.openGraceDate ?? null;
  const signedInWithGoogle = (await signedInPlayerToken()) === token;
  const mediaAccess = signedInWithGoogle ? "&session=1" : "";
  const imageUrl = player.imageUrl
    ? `${cromoMediaUrl("photo", player.imageUrl)}${mediaAccess}`
    : null;
  const clubCrestUrl = player.team.club.logoUrl
    ? `${cromoMediaUrl("crest", player.team.club.logoUrl)}${mediaAccess}`
    : null;

  const teammates = await database.player.findMany({
    where: {
      teamId: player.teamId,
      isArchived: false,
      id: { not: player.id },
    },
    select: { currentStreak: true, streakSeasonId: true },
  });
  const teammateStreaks = teammates.map((teammate) =>
    effectiveCurrentStreak({
      currentStreak: teammate.currentStreak,
      streakSeasonId: teammate.streakSeasonId,
      activeSeasonId,
    })
  );

  const rachaWeek = await loadRachaWeek(player.teamId, player.team.timezone);

  const selectedDate = resolveSelectedDate(date, openGraceDate ?? todayCivil);
  const sessionWindowStart = new Date(
    selectedDate.value.getTime() - 24 * 60 * 60 * 1000
  );
  const sessionWindowEnd = new Date(
    selectedDate.value.getTime() + 2 * 24 * 60 * 60 * 1000
  );

  const selectedEntry = await database.dailyEntry.findUnique({
    where: {
      playerId_date: { playerId: player.id, date: selectedDate.value },
    },
    select: {
      preFilledAt: true,
      postFilledAt: true,
      questionnaireVersionId: true,
    },
  });

  const selectedSessionCandidates = await database.teamSession.findMany({
    where: {
      teamId: player.teamId,
      startsAt: {
        gte: sessionWindowStart,
        lt: sessionWindowEnd,
      },
      status: "SCHEDULED",
    },
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      title: true,
      type: true,
      startsAt: true,
      endsAt: true,
      physicalTests: { select: { kind: true } },
    },
  });
  const selectedSession =
    selectedSessionCandidates.find(
      (session) =>
        toCivilDateString(session.startsAt, timeZone) === selectedDate.iso
    ) ?? null;

  // The day stays on the Version it was first submitted against; otherwise the live one.
  const versionId =
    selectedEntry?.questionnaireVersionId ??
    (await ensureLiveQuestionnaireVersion(database, player.teamId));
  const version = await loadQuestionnaireVersion(database, versionId);
  const preTemplate = version ? toPlayerFormTemplate(version, "PRE") : null;
  const postTemplate = version ? toPlayerFormTemplate(version, "POST") : null;

  return (
    <SessionPage
      accountControls={signedInWithGoogle ? <SignOutButton /> : null}
      ageBand={resolvedAge.ageBand}
      apiUrl={env.NEXT_PUBLIC_API_URL ?? ""}
      clubCrestUrl={clubCrestUrl}
      currentStreak={displayStreak}
      graceNote={openGraceDate ? graceNoteCopy(openGraceDate) : null}
      imageUrl={imageUrl}
      notice={playerAuthOptions ? <GoogleNotice playerId={player.id} /> : null}
      parentalSupervisionActive={resolvedAge.parentalSupervisionActive}
      playerName={player.name}
      playingPosition={player.playingPosition}
      postTemplate={postTemplate}
      preTemplate={preTemplate}
      pushConsent={{
        uiMode: pushConsent.uiMode,
        canSubscribe: pushConsent.canSubscribe,
        canOptOut: pushConsent.canOptOut,
      }}
      rachaWeekDays={rachaWeek.days}
      rachaWeekSessionCount={rachaWeek.sessionCount}
      selectedDate={selectedDate.iso}
      selectedEntry={
        selectedEntry
          ? {
              preFilledAt: selectedEntry.preFilledAt,
              postFilledAt: selectedEntry.postFilledAt,
            }
          : null
      }
      selectedSession={
        selectedSession
          ? {
              id: selectedSession.id,
              title: selectedSession.title,
              type: selectedSession.type,
              startsAt: selectedSession.startsAt.toISOString(),
              endsAt: selectedSession.endsAt.toISOString(),
              tests: testListLabel(
                selectedSession.physicalTests.map((test) => test.kind)
              ),
            }
          : null
      }
      shirtNumber={player.shirtNumber}
      teammateStreaks={teammateStreaks}
      teamName={player.team.name}
      todayCivil={todayCivil}
      token={token}
      vapidPublicKey={env.NEXT_PUBLIC_VAPID_PUBLIC_KEY}
    />
  );
};

export default PlayerPage;
