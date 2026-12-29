"use client";

import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/design-system/components/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@repo/design-system/components/sidebar";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, type ReactNode, useEffect } from "react";
import { PrimerosPasosPanel } from "@/features/primeros-pasos";
import {
  type AdminNavChild,
  type AdminNavItem,
  clubsNavItem,
  configurationNavItem,
  operationalNavigation,
} from "@/lib/admin-navigation";
import type { StaffContext } from "@/lib/auth-context";
import type { RecommendedSetupClubFacts } from "@/lib/recommended-setup";
import { isSettingsPath, settingsNavigation } from "@/lib/settings-navigation";
import { AppShellProvider } from "./app-shell-context";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { MOBILE_SHELL_SCROLL_PB_CLASS } from "./mobile-shell-chrome";
import { OperationalRouteMemory } from "./operational-route-memory";
import { SettingsVolverLink } from "./settings-volver-link";
import { SidebarUserMenu } from "./sidebar-user-menu";
import { TeamBranding } from "./team-branding";

type GlobalSidebarProperties = {
  readonly children: ReactNode;
  readonly staffContext: Pick<
    StaffContext,
    | "activeSeason"
    | "activeTeam"
    | "activeTeamSeasons"
    | "canCreateTeam"
    | "club"
    | "platformRole"
    | "role"
    | "teams"
  >;
  readonly userId: string;
  readonly recommendedSetupFacts: RecommendedSetupClubFacts;
};

const sidebarPrefetchHrefs = Array.from(
  new Set(
    [...operationalNavigation, configurationNavItem, ...settingsNavigation].map(
      (item) => item.href
    )
  )
);

function SidebarBrandingHeader({
  staffContext,
}: {
  readonly staffContext: GlobalSidebarProperties["staffContext"];
}) {
  return (
    <SidebarHeader className="gap-2 p-2">
      <div className="flex flex-row items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <TeamBranding
            clubLogoUrl={staffContext.club?.logoUrl ?? null}
            clubName={staffContext.club?.name ?? "LoadZone"}
            logoTreatment="ambient"
            showClubOnly
            teamLogoUrl={staffContext.activeTeam?.logoUrl ?? null}
            teamName={staffContext.activeTeam?.name ?? null}
          />
        </div>
      </div>
    </SidebarHeader>
  );
}

function SidebarNavChild({
  child,
  pathname,
}: {
  readonly child: AdminNavChild;
  readonly pathname: string;
}) {
  return (
    <SidebarMenuSubItem>
      {child.kind === "link" ? (
        <SidebarMenuSubButton
          isActive={child.match(pathname)}
          render={
            <Link href={child.href} prefetch>
              <span>{child.label}</span>
            </Link>
          }
        />
      ) : (
        <SidebarMenuSubButton
          aria-disabled="true"
          className="w-full"
          render={<button type="button" />}
        >
          <span className="flex-1 truncate text-left">{child.label}</span>
          <span className="shrink-0 overflow-visible rounded-full bg-bg-tertiary px-1.5 py-0.5 font-medium text-[10px] text-text-secondary uppercase tracking-wide">
            pronto
          </span>
        </SidebarMenuSubButton>
      )}
    </SidebarMenuSubItem>
  );
}

function SidebarNavGroup({
  item,
  items,
  pathname,
}: {
  readonly item: AdminNavItem;
  readonly items: readonly AdminNavChild[];
  readonly pathname: string;
}) {
  return (
    <Collapsible defaultOpen render={<SidebarMenuItem />}>
      <CollapsibleTrigger render={<SidebarMenuButton tooltip={item.label} />}>
        <item.icon weight="fill" />
        <span className="flex-1">{item.label}</span>
        <CaretDownIcon className="transition-transform group-data-[panel-open]/menu-button:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {items.map((child) => (
            <SidebarNavChild
              child={child}
              key={child.label}
              pathname={pathname}
            />
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

export const GlobalSidebar = ({
  children,
  staffContext,
  userId,
  recommendedSetupFacts,
}: GlobalSidebarProperties) => {
  const pathname = usePathname();
  const router = useRouter();
  const inSettings = isSettingsPath(pathname);

  useEffect(() => {
    for (const href of sidebarPrefetchHrefs) {
      router.prefetch(href);
    }
  }, [router]);

  return (
    <AppShellProvider value={staffContext}>
      <OperationalRouteMemory />
      <Sidebar collapsible="offcanvas" variant="inset">
        {inSettings ? (
          <Fragment />
        ) : (
          <SidebarBrandingHeader staffContext={staffContext} />
        )}

        <SidebarContent>
          {inSettings ? (
            <>
              <div className="p-2" />
              <SettingsVolverLink />

              <SidebarGroup className="pt-2">
                <SidebarGroupLabel>Ajustes</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {settingsNavigation
                      .filter(
                        (item) =>
                          !item.superAdminOnly ||
                          staffContext.platformRole === "SUPER_ADMIN"
                      )
                      .map((item) => (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton
                            isActive={item.match(pathname)}
                            render={
                              <Link href={item.href} prefetch>
                                <item.icon weight="fill" />
                                <span>{item.label}</span>
                              </Link>
                            }
                            tooltip={item.label}
                          />
                        </SidebarMenuItem>
                      ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </>
          ) : (
            <>
              <SidebarGroup>
                <SidebarGroupLabel>Operación</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {operationalNavigation.map((item) =>
                      item.children ? (
                        <SidebarNavGroup
                          item={item}
                          items={item.children}
                          key={item.href}
                          pathname={pathname}
                        />
                      ) : (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton
                            isActive={item.match(pathname)}
                            render={
                              <Link href={item.href} prefetch>
                                <item.icon weight="fill" />
                                <span>{item.label}</span>
                              </Link>
                            }
                            tooltip={item.label}
                          />
                        </SidebarMenuItem>
                      )
                    )}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>

              <SidebarGroup className="mt-auto pt-2">
                <SidebarGroupContent>
                  <SidebarMenu>
                    {[clubsNavItem, configurationNavItem]
                      .filter(
                        (item) =>
                          !item.superAdminOnly ||
                          staffContext.platformRole === "SUPER_ADMIN"
                      )
                      .map((item) => (
                        <SidebarMenuItem key={item.href}>
                          <SidebarMenuButton
                            isActive={item.match(pathname)}
                            render={
                              <Link href={item.href} prefetch>
                                <item.icon weight="fill" />
                                <span>{item.label}</span>
                              </Link>
                            }
                            tooltip={item.label}
                          />
                        </SidebarMenuItem>
                      ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </>
          )}
        </SidebarContent>

        {inSettings ? null : (
          <SidebarFooter className="gap-2">
            <PrimerosPasosPanel
              activeTeam={{
                hasActiveSeason: staffContext.activeSeason !== null,
                hasPlayers: false,
              }}
              clubFacts={recommendedSetupFacts}
              clubId={staffContext.club?.id ?? ""}
              userId={userId}
            />
            <SidebarUserMenu />
          </SidebarFooter>
        )}
      </Sidebar>
      <SidebarInset className="min-h-0 flex-1 overflow-hidden pb-0 md:pb-0">
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-y-contain",
            MOBILE_SHELL_SCROLL_PB_CLASS
          )}
        >
          {children}
        </div>
        <MobileBottomNav />
      </SidebarInset>
    </AppShellProvider>
  );
};
