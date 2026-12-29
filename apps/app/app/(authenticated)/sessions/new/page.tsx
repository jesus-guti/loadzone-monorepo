import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactElement } from "react";
import { SessionForm } from "@/features/sessions";
import { parseYmd } from "@/features/sessions/selected-day";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { formatYmd } from "@/lib/wall-clock";

export const metadata: Metadata = {
  title: "Nueva sesión | LoadZone",
};

type PageProps = {
  searchParams: Promise<{ date?: string }>;
};

const DEFAULT_START_HOUR = 18;

/** Today, or tomorrow once today's default start has passed. */
function defaultDay(): Date {
  const start = new Date();
  start.setHours(DEFAULT_START_HOUR, 0, 0, 0);
  if (start.getTime() < Date.now()) {
    start.setDate(start.getDate() + 1);
  }
  return start;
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
    redirect(`/sessions/new?date=${formatYmd(defaultDay())}`);
  }

  return <SessionForm date={date} defaultTime={`${DEFAULT_START_HOUR}:00`} />;
};

export default NewSessionPage;
