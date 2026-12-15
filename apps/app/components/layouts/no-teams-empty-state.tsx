"use client";

import { PlusIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";
import { useState } from "react";
import { CreateTeamDialog } from "@/features/settings/components/create-team-dialog";

type NoTeamsEmptyStateProps = {
  readonly clubName: string;
  readonly canCreateTeam: boolean;
};

/**
 * Shown inside the staff shell when the operating Club has no Team yet
 * (new Club, first Coordinator or Super Admin). Every Team-scoped route
 * lands here instead of a bare 404.
 */
export function NoTeamsEmptyState({
  clubName,
  canCreateTeam,
}: NoTeamsEmptyStateProps) {
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-lg flex-col items-center justify-center border border-border-secondary border-dashed bg-bg-secondary/30 p-12 text-center">
        <UsersThreeIcon
          className="mb-4 size-12 text-text-secondary"
          weight="regular"
        />
        <h2 className="font-semibold text-lg text-text-primary">
          {clubName} todavía no tiene equipos
        </h2>
        <p className="mt-1 text-sm text-text-secondary">
          {canCreateTeam
            ? "Crea el primer equipo para empezar a trabajar con jugadores, sesiones y wellness."
            : "Pide a un coordinador del club que cree un equipo."}
        </p>
        {canCreateTeam ? (
          <>
            <Button
              className="mt-4"
              onClick={() => setCreateOpen(true)}
              size="sm"
            >
              <PlusIcon className="mr-1 size-4" />
              Crear equipo
            </Button>
            <CreateTeamDialog
              defaultTimezone="Europe/Madrid"
              onOpenChange={setCreateOpen}
              open={createOpen}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
