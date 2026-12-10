import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EquipoSettingsForm } from "@/features/settings/components/equipo-settings-form";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Equipo | Configuración | LoadZone",
};

export default async function EquipoSettingsPage() {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }

  return (
    <EquipoSettingsForm
      initialCategory={staffContext.activeTeam.category ?? ""}
      initialDefaultFormation={staffContext.activeTeam.defaultFormation}
      initialTimezone={staffContext.activeTeam.timezone}
      key={staffContext.activeTeam.id}
      teamId={staffContext.activeTeam.id}
    />
  );
}
