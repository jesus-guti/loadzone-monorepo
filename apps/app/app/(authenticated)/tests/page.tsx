import { toCivilDateString } from "@repo/database/recoverable-streak";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/layouts/header";
import { loadSquad, loadTestResults } from "@/features/physical-tests/queries";
import { latestTestKind } from "@/features/physical-tests/test-history";
import { TestsAnalysis } from "@/features/physical-tests/tests-analysis";
import { parseTestsView } from "@/features/physical-tests/url";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { resolveTeamTimeZone } from "@/lib/team-timezone";

export const metadata: Metadata = {
  title: "Tests | LoadZone",
};

type TestsPageProperties = {
  searchParams: Promise<{
    test?: string | string[];
    jugador?: string | string[];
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
  const timeZone = resolveTeamTimeZone(staffContext.activeTeam.timezone);
  const players = await loadSquad(teamId);
  const playerIds = players.map((player) => player.id);
  const results = await loadTestResults({ teamId, timeZone, playerIds });
  const view = parseTestsView(await searchParams, {
    playerIds,
    fallbackKind: latestTestKind(results),
  });

  return (
    <>
      <Header page="Tests" pages={["LoadZone"]} />
      <TestsAnalysis
        players={players}
        results={results}
        today={toCivilDateString(new Date(), timeZone)}
        view={view}
      />
    </>
  );
};

export default TestsPage;
