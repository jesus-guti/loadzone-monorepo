import { PlusIcon } from "@phosphor-icons/react/ssr";
import { database } from "@repo/database";
import { testListLabel } from "@repo/database/physical-tests";
import { toWallClock } from "@repo/database/team-time";
import { Button } from "@repo/design-system/components/button";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { Header } from "@/components/layouts/header";
import { SessionsWorkspace } from "@/features/sessions/components/sessions-workspace";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { sessionOpenHref } from "@/lib/session-href";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

const CALENDAR_RANGE_DAYS = 90;

const SessionsLayout = async ({
  children,
}: {
  readonly children: ReactNode;
}): Promise<ReactElement> => {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.activeTeam && staffContext.club)) {
    notFound();
  }

  const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
  const now = new Date();
  const calendarStart = new Date(now);
  calendarStart.setDate(calendarStart.getDate() - CALENDAR_RANGE_DAYS);
  const calendarEnd = new Date(now);
  calendarEnd.setDate(calendarEnd.getDate() + CALENDAR_RANGE_DAYS);

  const calendarSessions = await database.teamSession.findMany({
    where: {
      teamId: staffContext.activeTeam.id,
      startsAt: { gte: calendarStart, lte: calendarEnd },
    },
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      startsAt: true,
      endsAt: true,
      physicalTests: { select: { kind: true } },
    },
    orderBy: { startsAt: "asc" },
  });

  return (
    <>
      <Header page="Sesiones" pages={["LoadZone"]}>
        <Button
          render={
            <Link aria-label="Añadir sesión" href="/sessions/new">
              <PlusIcon className="size-4 md:mr-1" />
              <span className="hidden md:inline">Añadir sesión</span>
            </Link>
          }
          size="sm"
        />
      </Header>
      <SessionsWorkspace
        sessions={calendarSessions.map((session) => ({
          id: session.id,
          title: session.title,
          type: session.type,
          status: session.status,
          startsAt: toWallClock(session.startsAt, timeZone),
          endsAt: toWallClock(session.endsAt, timeZone),
          href: sessionOpenHref(session.id),
          tests: testListLabel(session.physicalTests.map((test) => test.kind)),
        }))}
      >
        {children}
      </SessionsWorkspace>
    </>
  );
};

export default SessionsLayout;
