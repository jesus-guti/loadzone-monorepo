"use client";

import { SignOutIcon, UserCircleIcon } from "@phosphor-icons/react/ssr";
import { signOut, useSession } from "@repo/auth/client";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/design-system/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@repo/design-system/components/sidebar";
import { useState } from "react";
import { useAppShell } from "./app-shell-context";
import { EditProfileDialog } from "./edit-profile-dialog";

const WHITESPACE_PATTERN = /\s+/;

function getInitials(
  name: string | null | undefined,
  email: string | null
): string {
  if (name && name.trim().length > 0) {
    return name
      .trim()
      .split(WHITESPACE_PATTERN)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("");
  }

  return email?.slice(0, 2).toUpperCase() ?? "U";
}

function membershipRoleLabel(
  role: "COORDINATOR" | "STAFF" | "PLAYER" | null,
  platformRole: "USER" | "SUPER_ADMIN"
): string {
  if (role === null) {
    return platformRole === "SUPER_ADMIN" ? "Operador" : "Staff";
  }
  switch (role) {
    case "COORDINATOR":
      return "Coordinación";
    case "STAFF":
      return "Staff";
    default:
      return "Jugador/a";
  }
}

export function SidebarUserMenu() {
  const { data: session } = useSession();
  const user = session?.user;
  const { role, platformRole } = useAppShell();
  const [isProfileDialogOpen, setIsProfileDialogOpen] =
    useState<boolean>(false);

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <SidebarMenuButton
                  className="h-auto min-h-12 py-2 data-[state=open]:bg-bg-tertiary"
                  size="lg"
                >
                  <Avatar className="size-9 border border-border-secondary">
                    {user?.image ? (
                      <AvatarImage
                        alt={user.name ?? "Usuario"}
                        src={user.image}
                      />
                    ) : null}
                    <AvatarFallback className="bg-bg-secondary font-semibold text-text-primary text-xs">
                      {getInitials(user?.name, user?.email ?? null)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold text-text-primary">
                      {user?.name ?? "Usuario"}
                    </span>
                    <span className="truncate text-text-secondary text-xs">
                      {membershipRoleLabel(role, platformRole)}
                    </span>
                  </div>
                </SidebarMenuButton>
              }
            />
            <DropdownMenuContent align="start" className="w-64" side="top">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-sm text-text-primary">
                      {user?.name ?? "Usuario"}
                    </p>
                    <p className="truncate text-text-secondary text-xs">
                      {user?.email ?? ""}
                    </p>
                  </div>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={(event) => {
                  event.preventDefault();
                  setIsProfileDialogOpen(true);
                }}
              >
                <UserCircleIcon className="size-4" />
                Editar perfil
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={() => signOut({ callbackUrl: "/sign-in" })}
              >
                <SignOutIcon className="size-4" />
                Salir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
      <EditProfileDialog
        email={user?.email ?? ""}
        imageUrl={user?.image ?? null}
        name={user?.name ?? null}
        onOpenChange={setIsProfileDialogOpen}
        open={isProfileDialogOpen}
      />
    </>
  );
}
