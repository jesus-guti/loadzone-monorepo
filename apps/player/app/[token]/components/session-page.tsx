"use client";

import { CalendarBlankIcon } from "@phosphor-icons/react/CalendarBlank";
import { CheckCircleIcon } from "@phosphor-icons/react/CheckCircle";
import { HeartbeatIcon } from "@phosphor-icons/react/Heartbeat";
import { toFocusAgeBand } from "@repo/check-in-form/age-band";
import type { PlayerFormTemplate } from "@repo/check-in-form/check-in-types";
import {
  FOCUS_COPY,
  shouldShowAssistedPresence,
  shouldShowCareSilentNote,
} from "@repo/check-in-form/focus-copy";
import type { PlayingPosition } from "@repo/database/playing-position";
import { STREAK_APOLOGY_COPY } from "@repo/database/recoverable-streak";
import { Button } from "@repo/design-system/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@repo/design-system/components/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/design-system/components/tabs";
import { cn } from "@repo/design-system/lib/utils";
import { StreakCromo } from "@repo/streak-cromo";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { DatePicker } from "@/components/date-picker";
import { acknowledgeStreakApology } from "../actions/acknowledge-streak-apology";
import type { RachaWeekDay } from "../lib/racha-week";
import {
  sessionPageBottomPaddingClass,
  sessionPageBottomStyle,
  shouldReserveFixedSaveClearance,
} from "../lib/session-chrome";
import { PainAlertForm } from "./pain-alert-form";
import { PostSessionForm } from "./post-session-form";
import { PreSessionForm } from "./pre-session-form";
import { PushPrompt } from "./push-prompt";
import { RachaSheet } from "./racha-sheet";

type PolicyAgeBand = "ASSISTED" | "GUIDED" | "INDEPENDENT" | "UNASSIGNED";

type SessionPageProperties = {
  readonly token: string;
  readonly playerName: string;
  readonly teamName: string;
  readonly currentStreak: number;
  readonly playingPosition: PlayingPosition | null;
  readonly shirtNumber: number | null;
  /** Other non-archived teammates’ Recoverable Streaks (this Player excluded). */
  readonly teammateStreaks: readonly number[];
  readonly apiUrl: string;
  readonly vapidPublicKey: string | undefined;
  readonly selectedDate: string;
  readonly selectedEntry: {
    preFilledAt: Date | null;
    postFilledAt: Date | null;
  } | null;
  readonly selectedSession: {
    id: string;
    title: string;
    type: string;
    startsAt: string;
    endsAt: string;
    /** Names of the planned Physical Tests, or null when there are none. */
    tests: string | null;
  } | null;
  readonly preTemplate: PlayerFormTemplate | null;
  readonly postTemplate: PlayerFormTemplate | null;
  /** Resolved from Team/Club Age Band policy — never hard-coded ages in UI. */
  readonly ageBand: PolicyAgeBand;
  readonly parentalSupervisionActive: boolean;
  readonly pushConsent: {
    uiMode:
      | "offer_opt_in"
      | "offer_assisted_adult"
      | "subscribed"
      | "blocked"
      | "needs_guardian_consent";
    canSubscribe: boolean;
    canOptOut: boolean;
  };
  /** Token-scoped display URL when Player.imageUrl is set. */
  readonly imageUrl?: string | null;
  /** Club.logoUrl crest only — null omits crest (never Team logo). */
  readonly clubCrestUrl?: string | null;
  /** Monday–Sunday Team Session week chrome for the Racha sheet (JES-112). */
  readonly rachaWeekDays: readonly RachaWeekDay[];
  readonly rachaWeekSessionCount: number;
  /** Team-timezone civil today (YYYY-MM-DD). */
  readonly todayCivil: string;
  readonly graceNote: string | null;
  readonly showStreakApology: boolean;
};

function formatShortDate(value: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(value);
}

type SessionDayState = {
  date: string;
  activeTab?: string;
  editing?: "pre" | "post";
  preSaved?: boolean;
  postSaved?: boolean;
  serverStreak: number;
  streakCount?: number;
  streakRestarted?: boolean;
  showDateEdit?: boolean;
  careTriggered?: boolean;
};

export function SessionPage({
  token,
  playerName,
  teamName,
  currentStreak,
  playingPosition,
  shirtNumber,
  teammateStreaks,
  apiUrl,
  vapidPublicKey,
  selectedDate: date,
  selectedEntry,
  selectedSession,
  preTemplate,
  postTemplate,
  ageBand,
  parentalSupervisionActive,
  pushConsent,
  imageUrl = null,
  clubCrestUrl = null,
  rachaWeekDays,
  rachaWeekSessionCount,
  todayCivil,
  graceNote,
  showStreakApology,
}: SessionPageProperties) {
  const focusAgeBand = toFocusAgeBand(ageBand);
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [day, setDay] = useState<SessionDayState>({
    date,
    serverStreak: currentStreak,
  });
  const [painAlertOpen, setPainAlertOpen] = useState(false);
  const [apologyDismissed, setApologyDismissed] = useState(false);

  if (day.date !== date) {
    setDay({ date, serverStreak: currentStreak });
  } else if (day.serverStreak !== currentStreak) {
    setDay({ ...day, serverStreak: currentStreak, streakCount: undefined });
  }

  const updateDay = useCallback(
    (changes: Partial<Omit<SessionDayState, "date" | "serverStreak">>) => {
      setDay((previous) =>
        previous.date === date ? { ...previous, ...changes } : previous
      );
    },
    [date]
  );

  const preCompleted = day.preSaved || Boolean(selectedEntry?.preFilledAt);
  const postCompleted = day.postSaved || Boolean(selectedEntry?.postFilledAt);
  const activeTab =
    day.activeTab ?? (preCompleted && !postCompleted ? "post" : "pre");
  const editingPre = day.editing === "pre";
  const editingPost = day.editing === "post";
  const streakCount = day.streakCount ?? currentStreak;
  const streakRestarted = day.streakRestarted ?? false;
  const apologyVisible = showStreakApology && !apologyDismissed;
  const isTodaySelected = date === todayCivil;

  const handlePreComplete = useCallback(
    (result?: {
      careTriggered?: boolean;
      currentStreak?: number;
      restarted?: boolean;
    }) => {
      updateDay({
        preSaved: true,
        editing: undefined,
        activeTab: "post",
        ...(result?.careTriggered ? { careTriggered: true } : {}),
        ...(typeof result?.currentStreak === "number"
          ? {
              streakCount: result.currentStreak,
              streakRestarted: Boolean(result.restarted),
            }
          : {}),
      });
      startTransition(() => {
        router.refresh();
      });
    },
    [router, updateDay]
  );

  const handlePostComplete = useCallback(
    (result?: { currentStreak?: number; restarted?: boolean }) => {
      updateDay({
        postSaved: true,
        editing: undefined,
        ...(typeof result?.currentStreak === "number"
          ? {
              streakCount: result.currentStreak,
              streakRestarted: Boolean(result.restarted),
            }
          : {}),
      });
      startTransition(() => {
        router.refresh();
      });
    },
    [router, updateDay]
  );

  const handleDateChange = (nextDate: string) => {
    updateDay({ showDateEdit: false });
    startTransition(() => {
      router.replace(
        nextDate === todayCivil ? pathname : `${pathname}?date=${nextDate}`
      );
    });
  };

  const handleEditPre = () => updateDay({ editing: "pre", activeTab: "pre" });
  const handleEditPost = () =>
    updateDay({ editing: "post", activeTab: "post" });

  const firstName = playerName.split(" ")[0];
  const allDone = preCompleted && postCompleted;
  const showCelebration = allDone && !editingPre && !editingPost;
  const showPreDone = preCompleted && !editingPre;
  const showPostDone = postCompleted && !editingPost;
  const showCareNote = shouldShowCareSilentNote(
    focusAgeBand,
    day.careTriggered ?? false
  );
  const reserveFixedSaveClearance = shouldReserveFixedSaveClearance({
    showCelebration,
    activeTab,
    preCompleted,
    postCompleted,
    editingPre,
    editingPost,
    hasPreTemplate: preTemplate !== null,
    hasPostTemplate: postTemplate !== null,
  });

  return (
    <div
      className={cn(
        "mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-4 pt-5",
        sessionPageBottomPaddingClass(reserveFixedSaveClearance)
      )}
      data-age-band={ageBand}
      data-fixed-save-clearance={reserveFixedSaveClearance ? "on" : "off"}
      data-parental-supervision={parentalSupervisionActive ? "active" : "off"}
      style={sessionPageBottomStyle(reserveFixedSaveClearance)}
    >
      <header className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="truncate font-bold text-[1.75rem] text-text-primary leading-tight tracking-tight">
              Hola, {firstName}
            </h1>
            <button
              aria-label="Cambiar fecha"
              className="flex min-h-12 items-center gap-1.5 font-medium text-text-secondary text-xs transition hover:text-text-primary"
              onClick={() => updateDay({ showDateEdit: !day.showDateEdit })}
              type="button"
            >
              <CalendarBlankIcon className="h-3.5 w-3.5" weight="fill" />
              <span className="capitalize">
                {isTodaySelected
                  ? `Hoy · ${formatShortDate(new Date())}`
                  : formatShortDate(new Date(`${date}T00:00:00`))}
              </span>
            </button>
            {day.showDateEdit ? (
              <DatePicker
                className="mt-1"
                disabled={isPending}
                max={todayCivil}
                onChange={handleDateChange}
                triggerClassName="min-h-12 rounded-lg"
                value={date}
              />
            ) : null}
          </div>

          <div className="shrink-0">
            <RachaSheet
              clubCrestUrl={clubCrestUrl}
              imageUrl={imageUrl}
              playerName={playerName}
              playingPosition={playingPosition}
              restarted={streakRestarted}
              shirtNumber={shirtNumber}
              streakCount={streakCount}
              teammateStreaks={teammateStreaks}
              teamName={teamName}
              weekDays={rachaWeekDays}
              weekSessionCount={rachaWeekSessionCount}
            />
          </div>
        </div>

        {apologyVisible ? (
          <div className="space-y-3 rounded-2xl bg-bg-secondary px-4 py-3">
            <p className="text-sm text-text-primary">{STREAK_APOLOGY_COPY}</p>
            <Button
              className="min-h-12"
              onClick={() => {
                setApologyDismissed(true);
                startTransition(async () => {
                  try {
                    const { ok } = await acknowledgeStreakApology(token);
                    setApologyDismissed(ok);
                  } catch {
                    setApologyDismissed(false);
                  }
                });
              }}
              type="button"
            >
              Entendido
            </Button>
          </div>
        ) : null}

        {graceNote ? (
          <p className="text-sm text-text-secondary">{graceNote}</p>
        ) : null}

        {shouldShowAssistedPresence(focusAgeBand) ? (
          <p className="text-sm text-text-secondary">
            {FOCUS_COPY.assistedPresence}
          </p>
        ) : null}

        {selectedSession ? (
          <div className="flex items-center justify-between rounded-2xl bg-bg-secondary px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-semibold text-sm text-text-primary">
                {selectedSession.title}
              </p>
              <p className="text-text-secondary text-xs">
                {new Date(selectedSession.startsAt).toLocaleTimeString(
                  "es-ES",
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                )}
                {" – "}
                {new Date(selectedSession.endsAt).toLocaleTimeString("es-ES", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
              {selectedSession.tests ? (
                <p className="text-text-secondary text-xs">
                  Tests: {selectedSession.tests}
                </p>
              ) : null}
            </div>
            <span className="rounded-full bg-bg-primary px-2 py-0.5 font-medium text-text-secondary text-xs">
              {selectedSession.type}
            </span>
          </div>
        ) : null}
      </header>

      {showCelebration ? (
        <div className="space-y-6">
          <div className="flex flex-col items-center justify-center gap-4 px-4 py-12 text-center">
            <h2 className="font-semibold text-3xl text-text-primary tracking-tight">
              {FOCUS_COPY.completionTitle[focusAgeBand]}
            </h2>
            <p className="text-base text-text-secondary">
              {FOCUS_COPY.completionBody[focusAgeBand]}
            </p>
            {isTodaySelected ? (
              <StreakCromo
                clubCrestUrl={clubCrestUrl}
                imageUrl={imageUrl}
                playerName={playerName}
                playingPosition={playingPosition}
                restarted={streakRestarted}
                shirtNumber={shirtNumber}
                streakCount={streakCount}
                teammateStreaks={teammateStreaks}
                teamName={teamName}
              />
            ) : (
              <p className="text-sm text-text-tertiary">
                {FOCUS_COPY.pastDateDone}
              </p>
            )}
            {showCareNote ? (
              <p className="rounded-2xl bg-bg-tertiary px-4 py-3 text-sm text-text-secondary">
                {FOCUS_COPY.careSilentNote}
              </p>
            ) : null}
            <div className="mt-2 flex w-full flex-col gap-2">
              <Button
                className="h-12 min-h-12 rounded-full font-semibold text-sm"
                onClick={handleEditPre}
                type="button"
                variant="secondary"
              >
                {FOCUS_COPY.editPre}
              </Button>
              <Button
                className="h-12 min-h-12 rounded-full font-semibold text-sm"
                onClick={handleEditPost}
                type="button"
                variant="secondary"
              >
                {FOCUS_COPY.editPost}
              </Button>
            </div>
          </div>
          {isTodaySelected ? (
            <PushPrompt
              apiUrl={apiUrl}
              canOptOut={pushConsent.canOptOut}
              canSubscribe={pushConsent.canSubscribe}
              token={token}
              uiMode={pushConsent.uiMode}
              vapidPublicKey={vapidPublicKey}
            />
          ) : null}
        </div>
      ) : (
        <Tabs
          className="w-full min-w-0 flex-1 space-y-4"
          onValueChange={(tab) => updateDay({ activeTab: tab })}
          value={activeTab}
        >
          <TabsList
            className="grid h-12 w-full grid-cols-2 rounded-full border-0 bg-bg-secondary p-1"
            variant="segmented"
          >
            <TabsTrigger
              className={cn(
                "h-10 min-h-10 gap-1.5 rounded-full font-semibold text-sm"
              )}
              value="pre"
            >
              {preCompleted ? (
                <CheckCircleIcon className="h-4 w-4 text-brand" weight="fill" />
              ) : null}
              Pre-sesión
            </TabsTrigger>
            <TabsTrigger
              className={cn(
                "h-10 min-h-10 gap-1.5 rounded-full font-semibold text-sm"
              )}
              value="post"
            >
              {postCompleted ? (
                <CheckCircleIcon className="h-4 w-4 text-brand" weight="fill" />
              ) : null}
              Post-sesión
            </TabsTrigger>
          </TabsList>

          <TabsContent className="mt-0" value="pre">
            {showPreDone ? (
              <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                <p className="font-semibold text-base text-text-primary">
                  {FOCUS_COPY.preDoneTitle}
                </p>
                <p className="text-sm text-text-secondary">
                  {FOCUS_COPY.preDoneBody}
                </p>
                <div className="mt-2 flex w-full flex-col gap-2">
                  <Button
                    className="h-12 min-h-12 rounded-full px-6 font-semibold text-sm"
                    onClick={handleEditPre}
                    type="button"
                    variant="secondary"
                  >
                    {FOCUS_COPY.editPre}
                  </Button>
                  {postCompleted ? null : (
                    <Button
                      className="h-12 min-h-12 rounded-full px-6 font-semibold text-sm"
                      onClick={() => updateDay({ activeTab: "post" })}
                      type="button"
                    >
                      {FOCUS_COPY.goPost}
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <PreSessionForm
                ageBand={focusAgeBand}
                date={date}
                key={`${date}-pre`}
                onComplete={handlePreComplete}
                teamSessionId={selectedSession?.id ?? null}
                template={preTemplate}
                token={token}
              />
            )}
          </TabsContent>

          <TabsContent className="mt-0" value="post">
            {showPostDone ? (
              <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
                <p className="font-semibold text-base text-text-primary">
                  {FOCUS_COPY.postDoneTitle}
                </p>
                <p className="text-sm text-text-secondary">
                  {FOCUS_COPY.postDoneBody(firstName)}
                </p>
                <Button
                  className="mt-2 h-12 min-h-12 rounded-full px-6 font-semibold text-sm"
                  onClick={handleEditPost}
                  type="button"
                  variant="secondary"
                >
                  {FOCUS_COPY.editPost}
                </Button>
              </div>
            ) : (
              <PostSessionForm
                ageBand={focusAgeBand}
                date={date}
                key={`${date}-post`}
                onComplete={handlePostComplete}
                teamSessionId={selectedSession?.id ?? null}
                template={postTemplate}
                token={token}
              />
            )}
          </TabsContent>
        </Tabs>
      )}

      <footer className="mt-auto pt-4 text-center">
        <Sheet onOpenChange={setPainAlertOpen} open={painAlertOpen}>
          <SheetTrigger
            render={
              <button
                className="inline-flex min-h-12 items-center gap-1.5 font-medium text-text-secondary text-xs transition hover:text-danger"
                data-injury-report-trigger
                type="button"
              >
                <HeartbeatIcon className="h-3.5 w-3.5" weight="fill" />
                ¿Tienes una molestia? Enviar aviso
              </button>
            }
          />
          <SheetContent
            className="max-h-[90dvh] overflow-y-auto rounded-t-3xl"
            side="bottom"
          >
            <SheetHeader className="space-y-1 pb-0">
              <SheetTitle className="text-lg">Aviso de molestia</SheetTitle>
              <SheetDescription>
                Cuéntanos brevemente qué notas. Es un aviso para el equipo, no
                registra una lesión oficial.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">
              <PainAlertForm
                onSuccess={() => setPainAlertOpen(false)}
                token={token}
              />
            </div>
          </SheetContent>
        </Sheet>
        <p className="mt-2 text-[11px] text-text-tertiary">{teamName}</p>
      </footer>
    </div>
  );
}
