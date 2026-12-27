import type { CurrentUser } from "@repo/auth/server";
import type { Formation, MembershipRole, PlatformRole } from "@repo/database";
import {
  type AgeBandPolicy,
  parseAgeBandPolicy,
  resolveEffectiveAgeBandPolicy,
} from "@repo/database/age-band-policy";
import {
  type ReminderConsentPolicy,
  resolveEffectiveReminderConsentPolicy,
} from "@repo/database/reminder-consent";
import type {
  StaffClubRow,
  StaffMembershipInfo,
  StaffSeasonRow,
  StaffTeamRow,
} from "./staff-data-adapter";
import {
  formatSeasonLabel,
  pickDefaultSeasonForDate,
  resolveActiveTeamSnapshot,
  resolveSeasonFromCookie,
  staffCanCreateTeam,
} from "./staff-workspace-rules";
import { parseWellnessLimits, type WellnessLimits } from "./wellness-limits";

export type SeasonSummary = {
  id: string;
  name: string;
  label: string;
  startDate: Date;
  endDate: Date;
};

export type TeamSummary = {
  id: string;
  name: string;
  category: string | null;
  logoUrl: string | null;
  timezone: string;
  preSessionReminderMinutes: number | null;
  postSessionReminderMinutes: number | null;
  wellnessLimits: WellnessLimits | null;
  /** Raw Team override JSON (null = inherit Club / package defaults). */
  ageBandPolicyOverride: AgeBandPolicy | null;
  /** Effective policy after Club inheritance. */
  ageBandPolicy: AgeBandPolicy;
  ageBandPolicySource: "team" | "club" | "defaults";
  /** Effective Reminder Consent policy (Team JSON or package defaults). */
  reminderConsentPolicy: ReminderConsentPolicy;
  reminderConsentPolicySource: "team" | "defaults";
  minutesPromptHour: number;
  defaultFormation: Formation;
};

export type StaffClubSummary = {
  id: string;
  name: string;
  logoUrl: string | null;
  ageBandPolicy: AgeBandPolicy | null;
};

export type StaffContext = {
  user: CurrentUser;
  platformRole: PlatformRole;
  membershipId: string | null;
  role: MembershipRole | null;
  canCreateTeam: boolean;
  club: StaffClubSummary | null;
  teams: TeamSummary[];
  activeTeam: TeamSummary | null;
  activeTeamSeasons: SeasonSummary[];
  activeSeason: SeasonSummary | null;
  defaultTeam: TeamSummary | null;
  primaryTeam: TeamSummary | null;
};

type AssembleInput = {
  user: CurrentUser;
  membership: StaffMembershipInfo | null;
  club: StaffClubRow | null;
  teams: StaffTeamRow[];
  activeTeamSeasons: StaffSeasonRow[];
  requestedTeamId: string | null;
  requestedSeasonId: string | null;
  now: Date;
};

export function assembleStaffContext(input: AssembleInput): StaffContext {
  const {
    user,
    membership,
    club,
    teams: rawTeams,
    activeTeamSeasons,
    requestedTeamId,
    requestedSeasonId,
    now,
  } = input;

  const defaultTeam = rawTeams[0] ?? null;
  const activeTeam = resolveActiveTeamSnapshot(rawTeams, requestedTeamId);
  const clubAgeBandPolicy = club
    ? parseAgeBandPolicy(club.ageBandPolicy)
    : null;

  const transformedTeams: TeamSummary[] = rawTeams.map((team) => {
    const effective = resolveEffectiveAgeBandPolicy({
      teamPolicy: team.ageBandPolicy,
      clubPolicy: club?.ageBandPolicy ?? null,
    });
    const reminderConsent = resolveEffectiveReminderConsentPolicy({
      teamPolicy: team.reminderConsentPolicy,
    });
    return {
      id: team.id,
      name: team.name,
      category: team.category,
      logoUrl: team.logoUrl,
      timezone: team.timezone,
      preSessionReminderMinutes: team.preSessionReminderMinutes,
      postSessionReminderMinutes: team.postSessionReminderMinutes,
      wellnessLimits: parseWellnessLimits(team.wellnessLimits),
      ageBandPolicyOverride: parseAgeBandPolicy(team.ageBandPolicy),
      ageBandPolicy: effective.policy,
      ageBandPolicySource: effective.source,
      reminderConsentPolicy: reminderConsent.policy,
      reminderConsentPolicySource: reminderConsent.source,
      minutesPromptHour: team.minutesPromptHour,
      defaultFormation: team.defaultFormation,
    };
  });

  const transformedDefaultTeam =
    transformedTeams.find((team) => team.id === defaultTeam?.id) ?? null;
  const transformedActiveTeam =
    transformedTeams.find((team) => team.id === activeTeam?.id) ?? null;

  const defaultSeason = pickDefaultSeasonForDate(activeTeamSeasons, now);
  const activeSeasonRecord = resolveSeasonFromCookie(
    activeTeamSeasons,
    requestedSeasonId,
    defaultSeason
  );

  const seasonSummaries: SeasonSummary[] = activeTeamSeasons.map((season) => ({
    id: season.id,
    name: season.name,
    label: formatSeasonLabel(season.name),
    startDate: season.startDate,
    endDate: season.endDate,
  }));

  const activeSeason =
    seasonSummaries.find((season) => season.id === activeSeasonRecord?.id) ??
    null;

  let assembledClub: StaffClubSummary | null = null;
  if (membership) {
    assembledClub = {
      id: membership.clubId,
      name: club?.name ?? membership.clubName,
      logoUrl: club?.logoUrl ?? null,
      ageBandPolicy: clubAgeBandPolicy,
    };
  } else if (club) {
    assembledClub = {
      id: club.id,
      name: club.name,
      logoUrl: club.logoUrl,
      ageBandPolicy: clubAgeBandPolicy,
    };
  }

  return {
    user,
    platformRole: user.platformRole,
    membershipId: membership?.id ?? null,
    role: membership?.role ?? null,
    canCreateTeam: membership
      ? staffCanCreateTeam(membership.role, user.platformRole)
      : user.platformRole === "SUPER_ADMIN",
    club: assembledClub,
    teams: transformedTeams,
    activeTeam: transformedActiveTeam,
    activeTeamSeasons: seasonSummaries,
    activeSeason,
    defaultTeam: transformedDefaultTeam,
    primaryTeam: transformedActiveTeam,
  };
}
