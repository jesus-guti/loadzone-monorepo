import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { SessionForm } from "@/features/sessions";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Nueva sesión | LoadZone",
};

type PageProps = {
  searchParams: Promise<{ date?: string }>;
};

function pad(value: number): string {
  return `${value}`.padStart(2, "0");
}

function toYmd(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

const NewSessionPage = async ({
  searchParams,
}: PageProps): Promise<ReactElement> => {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.activeTeam && staffContext.club)) {
    notFound();
  }

  const params = await searchParams;
  const baseDate = params.date ? new Date(`${params.date}T18:00:00`) : null;
  const start =
    baseDate && !Number.isNaN(baseDate.getTime())
      ? baseDate
      : (() => {
          const future = new Date();
          future.setHours(18, 0, 0, 0);
          if (future.getTime() < Date.now()) {
            future.setDate(future.getDate() + 1);
          }
          return future;
        })();

  return (
    <>
      <Header page="Nueva sesión" pages={["LoadZone", "Sesiones"]} />
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <SessionForm
          date={toYmd(start)}
          defaultTime={`${pad(start.getHours())}:${pad(start.getMinutes())}`}
        />
      </div>
    </>
  );
};

export default NewSessionPage;
