"use client";

import { getSession, signIn } from "@repo/auth/client";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import { useState, useTransition } from "react";
import { acceptClubStaffInvitation } from "@/features/settings/actions/staff-invite-actions";

type StaffInviteAcceptFormProperties = {
  readonly rawToken: string;
  readonly email: string;
  readonly clubName: string;
  readonly existingUser: boolean;
};

const GENERIC_ERROR =
  "No se pudo aceptar la invitación. Revisa tu conexión e inténtalo de nuevo.";

function signInUrlAfterJoin(email: string, clubName: string): string {
  const params = new URLSearchParams({ email, joined: clubName });
  return `/sign-in?${params.toString()}`;
}

function navigateTo(url: string): void {
  window.location.assign(url);
}

async function enterAfterJoin(input: {
  email: string;
  clubName: string;
  password: string | undefined;
}): Promise<void> {
  if (input.password) {
    const result = await signIn("credentials", {
      email: input.email,
      password: input.password,
      redirect: false,
    });
    if (result?.ok && !result.error) {
      navigateTo("/");
      return;
    }
  } else {
    const session = await getSession();
    if (session?.user?.email?.toLowerCase() === input.email.toLowerCase()) {
      navigateTo("/");
      return;
    }
  }
  navigateTo(signInUrlAfterJoin(input.email, input.clubName));
}

export function StaffInviteAcceptForm({
  rawToken,
  email,
  clubName,
  existingUser,
}: StaffInviteAcceptFormProperties) {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        const credentials = existingUser
          ? { password: undefined, name: undefined }
          : { password, name };
        startTransition(async () => {
          try {
            const result = await acceptClubStaffInvitation({
              rawToken,
              password: credentials.password,
              name: credentials.name,
            });
            if (!result.success) {
              setError(result.error ?? "No se pudo aceptar la invitación.");
              return;
            }
          } catch {
            setError(GENERIC_ERROR);
            return;
          }
          try {
            await enterAfterJoin({
              email,
              clubName,
              password: credentials.password,
            });
          } catch {
            navigateTo(signInUrlAfterJoin(email, clubName));
          }
        });
      }}
    >
      <div>
        <h1 className="font-semibold text-2xl text-text-primary">
          Únete a {clubName}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Invitación para <span className="text-text-primary">{email}</span>
        </p>
      </div>

      <input
        autoComplete="username"
        name="email"
        readOnly
        type="hidden"
        value={email}
      />

      {existingUser ? (
        <p className="text-sm text-text-secondary">
          Ya tienes cuenta. Confirma para unirte a este club con la misma
          contraseña.
        </p>
      ) : (
        <>
          <div className="space-y-1">
            <label
              className="font-medium text-sm text-text-primary"
              htmlFor="invite-name"
            >
              Nombre (opcional)
            </label>
            <Input
              autoComplete="name"
              id="invite-name"
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
          </div>
          <div className="space-y-1">
            <label
              className="font-medium text-sm text-text-primary"
              htmlFor="invite-password"
            >
              Contraseña
            </label>
            <Input
              autoComplete="new-password"
              id="invite-password"
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            <p className="text-text-secondary text-xs">Mínimo 8 caracteres.</p>
          </div>
        </>
      )}

      {error ? (
        <p className="bg-danger/10 px-3 py-2 text-danger text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <Button disabled={isPending} type="submit">
        {existingUser ? "Unirme al club" : "Crear cuenta y unirme"}
      </Button>
    </form>
  );
}
