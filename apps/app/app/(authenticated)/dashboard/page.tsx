import { database } from "@repo/database";
import { resolveStorageUrl } from "@repo/storage/shared";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { DashboardScreen } from "@/features/dashboard/dashboard-screen";
import {
  type DashboardPlayer,
  defaultPlayerHref,
  parseDashboardQuery,
} from "@/features/dashboard/dashboard-state";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Dashboard | LoadZone",
};

type DashboardPageProps = {
  readonly searchParams: Promise<{
    vista?: string | string[];
    jugador?: string | string[];
  }>;
};

const DashboardPage = async ({
  searchParams,
}: DashboardPageProps): Promise<ReactElement> => {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }

  const query = parseDashboardQuery(await searchParams);
  const rows = await database.player.findMany({
    where: { teamId: staffContext.activeTeam.id, isArchived: false },
    select: { id: true, name: true, imageUrl: true },
    orderBy: { name: "asc" },
  });
  const players: DashboardPlayer[] = rows.map((player) => ({
    id: player.id,
    name: player.name,
    imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
  }));

  if (query.view === "jugador" && query.playerId === null) {
    const href = defaultPlayerHref(players);
    if (href) {
      redirect(href);
    }
  }

  return (
    <>
      <Header page="Dashboard" pages={["LoadZone"]} />
      <DashboardScreen players={players} query={query} />
    </>
  );
};

export default DashboardPage;
