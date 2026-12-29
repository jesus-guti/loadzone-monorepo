"use client";

import { GoogleLogoIcon } from "@phosphor-icons/react/GoogleLogo";
import { Button } from "@repo/design-system/components/button";
import { signIn, signOut } from "next-auth/react";
import { type ReactNode, useState, useTransition } from "react";
import { clearPlayerToken } from "../lib/token-storage";

type AccessButtonProperties = {
  readonly children: ReactNode;
  readonly onAccess: () => Promise<unknown>;
  readonly variant: "default" | "ghost" | "outline";
};

function AccessButton({ children, onAccess, variant }: AccessButtonProperties) {
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    setFailed(false);
    startTransition(async () => {
      try {
        await onAccess();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="space-y-2">
      <Button
        className="h-12 min-h-12 rounded-full px-5 font-semibold text-sm"
        disabled={isPending}
        onClick={handleClick}
        type="button"
        variant={variant}
      >
        {children}
      </Button>
      {failed ? (
        <p className="text-sm text-text-secondary" role="alert">
          No se pudo conectar. Inténtalo de nuevo.
        </p>
      ) : null}
    </div>
  );
}

export function GoogleSignInButton({
  label,
  variant = "default",
}: {
  readonly label: string;
  readonly variant?: "default" | "outline";
}) {
  return (
    <AccessButton
      onAccess={() => signIn("google", { callbackUrl: "/connect" })}
      variant={variant}
    >
      <GoogleLogoIcon weight="bold" />
      {label}
    </AccessButton>
  );
}

export function SignOutButton() {
  return (
    <AccessButton
      onAccess={() => {
        clearPlayerToken();
        navigator.serviceWorker?.controller?.postMessage({
          type: "SET_TOKEN",
          token: null,
        });
        return signOut({ callbackUrl: "/" });
      }}
      variant="ghost"
    >
      Cerrar sesión
    </AccessButton>
  );
}
