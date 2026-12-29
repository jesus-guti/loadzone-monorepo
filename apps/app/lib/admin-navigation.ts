import type { Icon } from "@phosphor-icons/react/dist/lib/types";
import {
  BuildingsIcon,
  CalendarDotsIcon,
  ChartBarIcon,
  GearSixIcon,
  HeartIcon,
  SquaresFourIcon,
  TimerIcon,
  UsersIcon,
} from "@phosphor-icons/react/ssr";

export type AdminNavChild =
  | {
      kind: "link";
      href: string;
      label: string;
      match: (pathname: string) => boolean;
    }
  | { kind: "soon"; label: string };

export type AdminNavItem = {
  href: string;
  icon: Icon;
  label: string;
  match: (pathname: string) => boolean;
  children?: readonly AdminNavChild[];
  /** Hidden unless the signed-in User is a Super Admin. */
  superAdminOnly?: boolean;
};

function matchesPath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Daily mobile footer. The rest lives in the “Más” sheet. */
export const mobilePrimaryNavigation: AdminNavItem[] = [
  {
    href: "/wellness",
    icon: HeartIcon,
    label: "Wellness",
    match: (pathname: string) => matchesPath(pathname, "/wellness"),
  },
  {
    href: "/sessions",
    icon: CalendarDotsIcon,
    label: "Sesiones",
    match: (pathname: string) => matchesPath(pathname, "/sessions"),
  },
  {
    href: "/carga",
    icon: ChartBarIcon,
    label: "Carga",
    match: (pathname: string) => matchesPath(pathname, "/carga"),
    children: [
      {
        kind: "link",
        href: "/carga",
        label: "Carga interna",
        match: (pathname: string) => matchesPath(pathname, "/carga"),
      },
      { kind: "soon", label: "Carga externa" },
    ],
  },
];

/** Entry screen. Sidebar and “Más” only — never a mobile footer tab. */
export const dashboardNavItem: AdminNavItem = {
  href: "/dashboard",
  icon: SquaresFourIcon,
  label: "Dashboard",
  match: (pathname: string) => matchesPath(pathname, "/dashboard"),
};

/** Sidebar list: dashboard, daily destinations, roster, and injuries. */
export const operationalNavigation: AdminNavItem[] = [
  dashboardNavItem,
  ...mobilePrimaryNavigation,
  {
    href: "/players",
    icon: UsersIcon,
    label: "Jugadores",
    match: (pathname: string) => matchesPath(pathname, "/players"),
  },
  {
    href: "/tests",
    icon: TimerIcon,
    label: "Tests",
    match: (pathname: string) => matchesPath(pathname, "/tests"),
  },
  {
    href: "/injuries",
    icon: HeartIcon,
    label: "Lesiones",
    match: (pathname: string) => matchesPath(pathname, "/injuries"),
  },
];

/** Operator console. Sidebar and “Más” only — never a mobile primary tab. */
export const clubsNavItem: AdminNavItem = {
  href: "/clubs",
  icon: BuildingsIcon,
  label: "Clubes",
  match: (pathname: string) => matchesPath(pathname, "/clubs"),
  superAdminOnly: true,
};

/** Alone at the bottom of the ops sidebar nav (above footer). */
export const configurationNavItem: AdminNavItem = {
  href: "/settings",
  icon: GearSixIcon,
  label: "Configuración",
  match: (pathname: string) => matchesPath(pathname, "/settings"),
};

/** “Más” sheet: operational items outside the footer, then Clubes and Configuración. */
export const mobileOverflowNavigation: AdminNavItem[] = [
  ...operationalNavigation.filter(
    (item) =>
      !mobilePrimaryNavigation.some((primary) => primary.href === item.href)
  ),
  clubsNavItem,
  configurationNavItem,
];
