import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PlayersTable, type PlayersTableRow } from "./players-table";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("../actions/player-actions", () => ({
  archivePlayer: vi.fn(),
  updatePlayerPhoto: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const players: PlayersTableRow[] = [
  {
    id: "bea",
    name: "Bea",
    imageUrl: null,
    token: "token-bea",
    status: "ILL",
    minutes: 100,
    currentStreak: 3,
    lastEntryDate: "2026-09-28T00:00:00.000Z",
  },
  {
    id: "alvaro",
    name: "Álvaro",
    imageUrl: null,
    token: "token-alvaro",
    status: "INJURED",
    minutes: 90,
    currentStreak: 0,
    lastEntryDate: null,
  },
  {
    id: "zoe",
    name: "Zoe",
    imageUrl: null,
    token: "token-zoe",
    status: "AVAILABLE",
    minutes: 9,
    currentStreak: 12,
    lastEntryDate: "2026-10-02T00:00:00.000Z",
  },
];

function names() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0]?.textContent);
}

function sortBy(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
  return names();
}

function sortState(name: string) {
  return screen.getByRole("columnheader", { name }).getAttribute("aria-sort");
}

it.each([
  {
    column: "Nombre",
    ascending: ["Álvaro", "Bea", "Zoe"],
    descending: ["Zoe", "Bea", "Álvaro"],
  },
  {
    column: "Estado",
    ascending: ["Zoe", "Bea", "Álvaro"],
    descending: ["Álvaro", "Bea", "Zoe"],
  },
  {
    column: "Minutos",
    ascending: ["Zoe", "Álvaro", "Bea"],
    descending: ["Bea", "Álvaro", "Zoe"],
  },
  {
    column: "Racha",
    ascending: ["Bea", "Zoe", "Álvaro"],
    descending: ["Zoe", "Bea", "Álvaro"],
  },
  {
    column: "Último registro",
    ascending: ["Bea", "Zoe", "Álvaro"],
    descending: ["Zoe", "Bea", "Álvaro"],
  },
])("sorts by $column in both directions with blanks last", ({
  column,
  ascending,
  descending,
}) => {
  render(<PlayersTable players={players} />);
  expect(sortBy(column)).toEqual(ascending);
  expect(sortState(column)).toBe("ascending");
  expect(sortBy(column)).toEqual(descending);
  expect(sortState(column)).toBe("descending");
});

it("keeps the received order until a heading is chosen and marks one column at a time", () => {
  render(<PlayersTable players={players} />);
  expect(names()).toEqual(["Bea", "Álvaro", "Zoe"]);
  expect(sortState("Nombre")).toBeNull();

  sortBy("Nombre");
  sortBy("Nombre");
  expect(sortBy("Minutos")).toEqual(["Zoe", "Álvaro", "Bea"]);
  expect(sortState("Nombre")).toBeNull();
  expect(sortState("Minutos")).toBe("ascending");
});

it("offers no sorting on the photo and actions columns", () => {
  render(<PlayersTable players={players} />);
  for (const name of ["Foto", "Acciones"]) {
    expect(
      within(screen.getByRole("columnheader", { name })).queryByRole("button")
    ).toBeNull();
  }
});

it("shows the stored day of the last entry in a browser west of UTC", () => {
  vi.stubEnv("TZ", "America/New_York");
  render(<PlayersTable players={players} />);
  expect(screen.getByText("28/9/2026")).toBeDefined();
  expect(screen.getByText("—")).toBeDefined();
});
