import {
  addCivilDays,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import { clockTime, toWallClock } from "@repo/database/team-time";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactElement } from "react";
import { SessionForm } from "@/features/sessions";
import { parseYmd } from "@/features/sessions/selected-day";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

export const metadata: Metadata = {
  title: "Nueva sesión | LoadZone",
};

type PageProps = {
  searchParams: Promise<{ date?: string }>;
};

const DEFAULT_START = "18:00";

/** Today, or tomorrow once today's default start has passed. */
function defaultDay(timeZone: string): string {
  const now = new Date();
  const today = toCivilDateString(now, timeZone);
  return clockTime(toWallClock(now, timeZone)) > DEFAULT_START
    ? addCivilDays(today, 1)
    : today;
}

const NewSessionPage = async ({
  searchParams,
}: PageProps): Promise<ReactElement> => {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.activeTeam && staffContext.club)) {
    notFound();
  }

  const { date } = await searchParams;
  if (!(date && parseYmd(date))) {
    const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
    redirect(`/sessions/new?date=${defaultDay(timeZone)}`);
  }

  return <SessionForm date={date} defaultTime={DEFAULT_START} />;
};

export default NewSessionPage;
