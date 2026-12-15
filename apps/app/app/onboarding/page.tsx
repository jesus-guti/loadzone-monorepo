import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CreateTeamForm } from "@/features/teams";
import {
  getCurrentStaffContext,
  getCurrentUserState,
} from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Configura tu equipo | LoadZone",
};

const OnboardingPage = async () => {
  const user = await getCurrentUserState();
  if (!user) {
    redirect("/sign-in");
  }
  if (user.memberships.length > 0) {
    // The authenticated shell sends staff with no visible team here, so only
    // bounce back when a team exists; otherwise the two redirects loop forever.
    const staffContext = await getCurrentStaffContext();
    if (
      staffContext &&
      (staffContext.teams.length > 0 || staffContext.canCreateTeam)
    ) {
      redirect("/");
    }
    return <ClubWithoutTeams clubName={staffContext?.club?.name ?? null} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <h1 className="font-bold text-3xl tracking-tight">
            Bienvenido a LoadZone
          </h1>
          <p className="mt-2 text-muted-foreground">
            Crea tu club y tu primer equipo para empezar a trabajar con tus
            jugadores.
          </p>
        </div>

        <div className="border bg-card p-6 shadow-sm">
          <CreateTeamForm />
        </div>

        <p className="text-center text-muted-foreground text-xs">
          Después podrás añadir jugadores, temporadas, sesiones y formularios
          desde el panel.
        </p>
      </div>
    </div>
  );
};

function ClubWithoutTeams({ clubName }: { readonly clubName: string | null }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4 text-center">
        <h1 className="font-bold text-2xl tracking-tight">
          {clubName
            ? `Ya formas parte de ${clubName}`
            : "Ya formas parte del club"}
        </h1>
        <p className="text-muted-foreground text-sm">
          Todavía no tienes ningún equipo asignado. Pide a un coordinador del
          club que cree un equipo o te dé acceso, y vuelve a entrar.
        </p>
        <Link className="text-sm underline" href="/api/auth/signout">
          Cerrar sesión
        </Link>
      </div>
    </div>
  );
}

export default OnboardingPage;
