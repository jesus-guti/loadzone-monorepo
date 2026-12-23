import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Sesiones | LoadZone",
};

/** The calendar lives in the layout; this route adds no sheet. */
const SessionsPage = async (): Promise<null> => {
  const staffContext = await getCurrentStaffContext();
  if (!(staffContext?.activeTeam && staffContext.club)) {
    notFound();
  }
  return null;
};

export default SessionsPage;
