import { resolveEffectiveAgeBandPolicy } from "@repo/database/age-band-policy";
import { resolveEffectiveReminderConsentPolicy } from "@repo/database/reminder-consent";
import { SidebarProvider } from "@repo/design-system/components/sidebar";
import { notFound } from "next/navigation";
import type { ComponentProps, ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { GlobalSidebar } from "@/components/layouts/sidebar";
import type { CalendarSession } from "@/features/sessions/components/session-calendar";
import { SessionDetailBody } from "@/features/sessions/components/session-detail-body";
import { SessionsWorkspace } from "@/features/sessions/components/sessions-workspace";

const CLUB_NAME = "CD Valdeluz";
const MATCH_TITLE = "Partido vs UD Monteclaro";
const MATCH_LOCATION = "Campo Municipal La Dehesa";

const CREST_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M6 6h52v28c0 14-12 22-26 26C18 56 6 48 6 34z" fill="#fff" stroke="#111" stroke-width="4"/><path d="M6 22h52" stroke="#111" stroke-width="4"/><text x="32" y="45" font-family="Arial, sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="#111">VA</text></svg>';
const CREST_URL = `data:image/svg+xml,${encodeURIComponent(CREST_SVG)}`;

const STARTER_NAMES: readonly string[] = [
  "Iker Salvatierra",
  "Adrián Bermejo",
  "Hugo Carrasco",
  "Mario Villanueva",
  "Álvaro Quintana",
  "Sergio Montalbán",
  "Daniel Arroyo",
  "Pablo Echeverría",
  "Javier Lozano",
  "Alejandro Ferreiro",
  "Rubén Castellanos",
];

const BENCH_NAMES: readonly string[] = [
  "Nicolás Barrenechea",
  "Diego Solís",
  "Marcos Peñalver",
  "Gonzalo Ibarra",
  "Samuel Ordóñez",
  "Lucas Manzanares",
  "Izan Robledo",
];

const PLAYERS = [...STARTER_NAMES, ...BENCH_NAMES].map((name, index) => ({
  id: `p${index}`,
  imageUrl: null,
  name,
}));

const STARTER_IDS = PLAYERS.slice(0, STARTER_NAMES.length).map(
  (player) => player.id
);
const BENCH_IDS = PLAYERS.slice(STARTER_NAMES.length).map(
  (player) => player.id
);

const TEAM = {
  id: "fixture-team",
  name: "Juvenil A",
  category: "Juvenil",
  logoUrl: null,
  timezone: "Europe/Madrid",
  preSessionReminderMinutes: 60,
  postSessionReminderMinutes: 30,
  wellnessLimits: null,
  ageBandPolicyOverride: null,
  ageBandPolicy: resolveEffectiveAgeBandPolicy({
    teamPolicy: null,
    clubPolicy: null,
  }).policy,
  ageBandPolicySource: "defaults",
  reminderConsentPolicy: resolveEffectiveReminderConsentPolicy({
    teamPolicy: null,
  }).policy,
  reminderConsentPolicySource: "defaults",
  minutesPromptHour: 20,
  defaultFormation: "F_4_3_3",
} as const;

const SEASON = {
  id: "fixture-season",
  name: "2026-2027",
  label: "26/27",
  startDate: new Date("2026-08-01T00:00:00.000Z"),
  endDate: new Date("2027-06-30T00:00:00.000Z"),
};

const STAFF_CONTEXT: ComponentProps<typeof GlobalSidebar>["staffContext"] = {
  activeSeason: SEASON,
  activeTeam: TEAM,
  activeTeamSeasons: [SEASON],
  canCreateTeam: false,
  club: {
    id: "fixture-club",
    name: CLUB_NAME,
    logoUrl: CREST_URL,
    ageBandPolicy: null,
  },
  platformRole: "USER",
  role: "STAFF",
  teams: [TEAM],
};

const CALENDAR: readonly CalendarSession[] = [
  {
    id: "s1",
    title: "Entrenamiento MD-3",
    type: "TRAINING" as const,
    startsAt: "2026-12-09T19:00",
    endsAt: "2026-12-09T20:30",
  },
  {
    id: "s2",
    title: "Entrenamiento MD-1",
    type: "TRAINING" as const,
    startsAt: "2026-12-11T19:00",
    endsAt: "2026-12-11T20:15",
  },
  {
    id: "s3",
    title: MATCH_TITLE,
    type: "MATCH" as const,
    startsAt: "2026-12-13T18:00",
    endsAt: "2026-12-13T19:45",
  },
  {
    id: "s4",
    title: "Recuperación",
    type: "RECOVERY" as const,
    startsAt: "2026-12-14T18:00",
    endsAt: "2026-12-14T18:45",
  },
].map((session) => ({
  ...session,
  status: "SCHEDULED",
  href: `/sessions/${session.id}`,
  tests: null,
}));

export default function LineupPrintFixturePage(): ReactElement {
  if (process.env.LINEUP_PRINT_FIXTURE !== "1") {
    notFound();
  }
  return (
    <SidebarProvider className="h-svh min-h-0 overflow-hidden" open>
      <GlobalSidebar
        recommendedSetupFacts={{
          hasClubLogo: true,
          hasAnySeason: true,
          hasAnyPlayer: true,
          hasAnySession: true,
        }}
        staffContext={STAFF_CONTEXT}
        userId="fixture-user"
      >
        <Header page="Sesiones" pages={["LoadZone"]} />
        <SessionsWorkspace sessions={CALENDAR}>
          <SessionDetailBody
            lineup={{
              heading: {
                club: CLUB_NAME,
                team: TEAM.name,
                crestUrl: CREST_URL,
                title: MATCH_TITLE,
                location: MATCH_LOCATION,
              },
              initialBench: BENCH_IDS,
              initialFormation: "F_4_3_3",
              initialStarters: STARTER_IDS,
              initialSubs: [
                { minute: 60, playerOutId: "p9", playerInId: "p11" },
                { minute: 75, playerOutId: "p6", playerInId: "p13" },
              ],
              players: PLAYERS,
              sessionId: "s3",
              startsAt: "2026-12-13T17:00:00.000Z",
              timeZone: TEAM.timezone,
            }}
            session={{
              id: "s3",
              title: MATCH_TITLE,
              description: null,
              location: MATCH_LOCATION,
              notes: null,
              type: "MATCH",
              status: "SCHEDULED",
              startsAt: new Date("2026-12-13T18:00:00"),
              endsAt: new Date("2026-12-13T19:45:00"),
              seriesId: null,
              preReminderMinutes: 60,
              postReminderMinutes: 30,
              sharedMinutes: null,
              externalLoads: [],
            }}
            tests={{ kinds: [], sheets: [], date: "2026-12-13" }}
            training={null}
          />
        </SessionsWorkspace>
      </GlobalSidebar>
    </SidebarProvider>
  );
}
