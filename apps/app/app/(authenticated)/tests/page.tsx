import { toCivilDateString } from "@repo/database/recoverable-streak";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/layouts/header";
import {
  loadSquadTestRows,
  loadUpcomingSessions,
} from "@/features/physical-tests/queries";
import { SquadTestSheet } from "@/features/physical-tests/squad-test-sheet";
import { parseTestsSearchParams } from "@/features/physical-tests/url";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Tests | LoadZone",
};

type TestsPageProperties = {
  searchParams: Promise<{
    test?: string | string[];
    fecha?: string | string[];
  }>;
};

const TestsPage = async ({
  searchParams,
}: TestsPageProperties): Promise<React.JSX.Element> => {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }

  const teamId = staffContext.activeTeam.id;
  const timeZone = staffContext.activeTeam.timezone || "Europe/Madrid";
  const today = toCivilDateString(new Date(), timeZone);
  const { kind, date } = parseTestsSearchParams(await searchParams, today);
  const [rows, upcomingSessions] = await Promise.all([
    loadSquadTestRows({ teamId, kind, date }),
    loadUpcomingSessions(teamId),
  ]);

  return (
    <>
      <Header page="Tests" pages={["LoadZone"]} />
      <SquadTestSheet
        date={date}
        kind={kind}
        rows={rows}
        today={today}
        upcomingSessions={upcomingSessions}
      />
    </>
  );
};

export default TestsPage;
