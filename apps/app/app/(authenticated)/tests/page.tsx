import { toCivilDateString } from "@repo/database/recoverable-streak";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/layouts/header";
import { loadSquadTestRows } from "@/features/physical-tests/queries";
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

  const today = toCivilDateString(
    new Date(),
    staffContext.activeTeam.timezone || "Europe/Madrid"
  );
  const { kind, date } = parseTestsSearchParams(await searchParams, today);
  const rows = await loadSquadTestRows({
    teamId: staffContext.activeTeam.id,
    kind,
    date,
  });

  return (
    <>
      <Header page="Tests" pages={["LoadZone"]} />
      <SquadTestSheet date={date} kind={kind} rows={rows} today={today} />
    </>
  );
};

export default TestsPage;
