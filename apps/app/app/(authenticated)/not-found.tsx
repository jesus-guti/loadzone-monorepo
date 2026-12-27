import type { ReactElement } from "react";
import { NoTeamsEmptyState } from "@/components/layouts/no-teams-empty-state";
import { getCurrentStaffContext } from "@/lib/auth-context";

/**
 * Team-scoped pages call notFound() when there is no active Team. For a Club
 * with no Team yet that is not a missing page: offer to create the first Team.
 */
export default async function AuthenticatedNotFound(): Promise<ReactElement> {
  const staffContext = await getCurrentStaffContext();

  if (staffContext?.club && staffContext.teams.length === 0) {
    return (
      <NoTeamsEmptyState
        canCreateTeam={staffContext.canCreateTeam}
        clubName={staffContext.club.name}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h2 className="font-semibold text-lg text-text-primary">
        Página no encontrada
      </h2>
      <p className="text-sm text-text-secondary">
        Esta página no existe o no tienes acceso a ella.
      </p>
    </div>
  );
}
