"use client";

import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { Label } from "@repo/design-system/components/label";
import { useActionState } from "react";
import { createTeam } from "../actions/create-team";

export function CreateTeamForm() {
  const [state, action, isPending] = useActionState(createTeam, {
    success: false,
  });

  return (
    <form action={action} className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="clubName">Nombre del club</Label>
        <Input
          autoFocus
          id="clubName"
          maxLength={100}
          minLength={2}
          name="clubName"
          placeholder="Ej: Club Deportivo Villa Real"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="teamName">Nombre del equipo</Label>
        <Input
          id="teamName"
          maxLength={100}
          minLength={2}
          name="teamName"
          placeholder="Ej: Juvenil A"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="teamCategory">Categoría (opcional)</Label>
        <Input
          id="teamCategory"
          maxLength={100}
          name="teamCategory"
          placeholder="Ej: Juvenil, Cadete, Senior"
        />
      </div>

      {state.error ? (
        <p className="text-destructive text-sm">{state.error}</p>
      ) : null}

      <Button className="w-full" disabled={isPending} type="submit">
        {isPending ? "Creando..." : "Crear club y equipo"}
      </Button>
    </form>
  );
}
