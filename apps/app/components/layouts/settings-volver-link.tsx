"use client";

import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@repo/design-system/components/sidebar";
import { useIsHydrated } from "@repo/design-system/hooks/use-mobile";
import Link from "next/link";
import { DEFAULT_VOLVER_MEMORY, readVolverMemory } from "@/lib/settings-volver";

export function SettingsVolverLink() {
  const memory = useIsHydrated() ? readVolverMemory() : DEFAULT_VOLVER_MEMORY;
  const label = `Volver a ${memory.label}`;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          render={
            <Link href={memory.href} prefetch>
              <ArrowLeftIcon className="size-4 shrink-0" weight="fill" />
              <span>{label}</span>
            </Link>
          }
          tooltip={label}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
