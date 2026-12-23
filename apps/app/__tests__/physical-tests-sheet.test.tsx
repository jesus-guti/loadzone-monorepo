import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SquadTestRow } from "@/features/physical-tests/queries";
import { SquadTestSheet } from "@/features/physical-tests/squad-test-sheet";

const stubs = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock("@/features/physical-tests/actions", () => ({
  savePhysicalTestResult: stubs.save,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
}));

const ANA_LINK = /Ana/;

const rows: SquadTestRow[] = [
  {
    playerId: "ana",
    name: "Ana",
    imageUrl: null,
    value: null,
    previous: { date: "2026-12-16", value: 33 },
  },
  {
    playerId: "bea",
    name: "Bea",
    imageUrl: null,
    value: 30,
    previous: null,
  },
];

function sheet(sheetRows: SquadTestRow[] = rows) {
  return (
    <SquadTestSheet
      date="2026-12-23"
      kind="CMJ"
      rows={sheetRows}
      today="2026-12-23"
    />
  );
}

function field(name: string): HTMLInputElement {
  return screen.getByRole("textbox", { name: `CMJ de ${name}` });
}

function type(input: HTMLInputElement, value: string) {
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
}

async function leave(input: HTMLInputElement) {
  await act(async () => input.blur());
}

/** Holds the next save in flight until the test answers it. */
function holdNextSave(): (result: { success: true }) => void {
  let answer: (result: { success: true }) => void = vi.fn();
  stubs.save.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    })
  );
  return (result) => answer(result);
}

beforeEach(() => {
  stubs.save.mockReset();
  stubs.save.mockResolvedValue({ success: true });
});
afterEach(cleanup);

describe("squad test sheet", () => {
  it("saves on Enter, moves to the next player and counts the result", async () => {
    render(sheet());
    screen.getByText("1 de 2 anotados");
    screen.getByText("Anterior: 33,0 cm · 16 dic");

    type(field("Ana"), "34.2");
    await act(async () => {
      fireEvent.keyDown(field("Ana"), { key: "Enter" });
    });

    expect(document.activeElement).toBe(field("Bea"));
    expect(stubs.save.mock.calls).toEqual([
      [{ playerId: "ana", kind: "CMJ", date: "2026-12-23", value: 34.2 }],
    ]);
    expect(field("Ana").value).toBe("34,2");
    screen.getByText("+1,2 cm");
    screen.getByText("2 de 2 anotados");
    screen.getByText("Guardado");

    await act(async () => {
      fireEvent.keyDown(field("Bea"), { key: "Enter" });
    });
    expect(document.activeElement).toBe(document.body);
    expect(stubs.save).toHaveBeenCalledTimes(1);
  });

  it("does not save an untouched or retyped value", async () => {
    render(sheet());

    act(() => field("Bea").focus());
    await leave(field("Bea"));
    type(field("Bea"), "30.0");
    await leave(field("Bea"));

    expect(stubs.save).not.toHaveBeenCalled();
    expect(field("Bea").value).toBe("30,0");
  });

  it("shows why a value is invalid and keeps it without calling the server", async () => {
    render(sheet());

    type(field("Ana"), "340");
    await leave(field("Ana"));

    expect(stubs.save).not.toHaveBeenCalled();
    expect(field("Ana").value).toBe("340");
    expect(field("Ana").getAttribute("aria-invalid")).toBe("true");
    const message = screen.getByText("Entre 5,0 y 100,0 cm");
    expect(field("Ana").getAttribute("aria-describedby")).toBe(message.id);
  });

  it("restores the saved value on Escape", async () => {
    render(sheet());

    type(field("Bea"), "99");
    fireEvent.keyDown(field("Bea"), { key: "Escape" });
    expect(field("Bea").value).toBe("30,0");
    await leave(field("Bea"));

    expect(stubs.save).not.toHaveBeenCalled();
  });

  it("deletes the result when the field is emptied", async () => {
    render(sheet());

    type(field("Bea"), "");
    await leave(field("Bea"));

    expect(stubs.save.mock.calls).toEqual([
      [{ playerId: "bea", kind: "CMJ", date: "2026-12-23", value: null }],
    ]);
    expect(field("Bea").value).toBe("");
    screen.getByText("0 de 2 anotados");
  });

  it("keeps a failed value and retries it on blur or with the button", async () => {
    stubs.save
      .mockResolvedValueOnce({ success: false, error: "Sin conexión" })
      .mockRejectedValueOnce(new Error("offline"));
    render(sheet());

    type(field("Ana"), "34");
    await leave(field("Ana"));
    screen.getByText("Sin conexión");
    expect(field("Ana").value).toBe("34");

    act(() => field("Ana").focus());
    await leave(field("Ana"));
    screen.getByText("No se pudo guardar. Revisa la conexión.");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    });
    expect(stubs.save).toHaveBeenCalledTimes(3);
    expect(field("Ana").value).toBe("34,0");
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  });

  it("does not let a slow earlier save mark a newer draft as saved", async () => {
    const answerFirst = holdNextSave();
    render(sheet());

    type(field("Ana"), "34");
    await leave(field("Ana"));
    type(field("Ana"), "35");
    await act(async () => answerFirst({ success: true }));

    expect(field("Ana").value).toBe("35");
    expect(screen.queryByText("Guardado")).toBeNull();
    await leave(field("Ana"));
    expect(stubs.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ value: 35 })
    );
    expect(field("Ana").value).toBe("35,0");
  });

  it("sends the saved value again when it replaces one still in flight", async () => {
    holdNextSave();
    render(sheet());

    type(field("Bea"), "31");
    await leave(field("Bea"));
    type(field("Bea"), "30");
    await leave(field("Bea"));

    expect(stubs.save.mock.calls.map(([call]) => call.value)).toEqual([31, 30]);
  });

  it("keeps what is being typed through a server refresh and shows other updates", () => {
    const view = render(sheet());
    type(field("Ana"), "3");

    view.rerender(sheet(rows.map((row) => ({ ...row, value: 41 }))));

    expect(field("Ana").value).toBe("3");
    expect(field("Bea").value).toBe("41,0");
  });

  it("links each player to the Tests tab and marks the selected test", () => {
    render(sheet());

    expect(
      screen.getByRole("link", { name: ANA_LINK }).getAttribute("href")
    ).toBe("/players/ana?tab=tests");
    expect(
      screen.getByRole("link", { name: "CMJ" }).getAttribute("aria-current")
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: "Peso" }).getAttribute("href")
    ).toBe("/tests?test=body_weight");
  });

  it("points to player creation when the team is empty", () => {
    render(sheet([]));

    expect(
      screen.getByRole("link", { name: "Añadir jugador" }).getAttribute("href")
    ).toBe("/players/new");
  });
});
