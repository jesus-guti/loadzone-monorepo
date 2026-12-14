import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamInjuriesList } from "@/features/injuries/components/team-injuries-list";
import type { TeamInjuriesListPayload } from "@/features/injuries/types";

const HISTORY_BUTTON_NAME = /Histórico/;

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => (
    // biome-ignore lint/performance/noImgElement: test stub for next/image
    <img alt={alt} height={1} width={1} />
  ),
}));

vi.mock("@/features/injuries/components/register-injury-dialog", () => ({
  RegisterInjuryDialog: () => null,
}));

vi.mock("@/features/injuries/components/dismiss-pain-alert-button", () => ({
  DismissPainAlertButton: () => <button type="button">Descartar</button>,
}));

afterEach(() => {
  cleanup();
});

const data: TeamInjuriesListPayload = {
  painAlerts: [
    {
      id: "a1",
      playerId: "p1",
      playerName: "Ana Aviso",
      reportedAt: "2026-12-09T10:00:00.000Z",
      title: "Molestia",
      summary: null,
      bodyPart: null,
    },
  ],
  activeInjuries: [
    {
      id: "i1",
      playerId: "p2",
      playerName: "Bea Lesionada",
      startDate: "2026-12-01",
      endDate: null,
      cause: "Esguince",
      regionLabels: ["Rodilla derecha"],
      regionIds: [],
      regionDetail: null,
    },
  ],
  closedInjuries: [
    {
      id: "i2",
      playerId: "p3",
      playerName: "Carla Alta",
      startDate: "2026-10-01",
      endDate: "2026-10-20",
      cause: "Sobrecarga",
      regionLabels: ["Tobillo derecho"],
      regionIds: [],
      regionDetail: null,
    },
  ],
};

function renderList(): ReturnType<typeof render> {
  return render(<TeamInjuriesList data={data} todayCivil="2026-12-09" />);
}

describe("TeamInjuriesList layout", () => {
  it("orders avisos, lesionados ahora, then histórico", () => {
    renderList();
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Pendiente de staff",
      "Lesionados ahora",
      "Histórico",
    ]);
  });

  it("keeps histórico collapsed until opened", () => {
    renderList();
    const trigger = screen.getByRole("button", { name: HISTORY_BUTTON_NAME });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Carla Alta")).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Carla Alta")).toBeTruthy();
  });
});
