import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SessionTestSheet,
  SquadTestRow,
} from "@/features/physical-tests/queries";
import { TestSheet } from "@/features/physical-tests/session-test-sheet";
import {
  type SessionTests,
  SessionTestsSection,
} from "@/features/physical-tests/session-tests-section";
import { TestResultField } from "@/features/physical-tests/test-result-field";

const stubs = vi.hoisted(() => ({
  save: vi.fn(),
  plan: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/features/physical-tests/actions", () => ({
  savePhysicalTestResult: stubs.save,
  setSessionTest: stubs.plan,
}));
vi.mock("@repo/design-system/components/sonner", () => ({
  toast: { error: stubs.toastError },
}));

const ANA_LINK = /Ana/;
const CMJ_TRIGGER = /^CMJ\s*\d/;
const WEIGHT_TRIGGER = /^Peso\s*\d/;

const rows: SquadTestRow[] = [
  {
    playerId: "ana",
    name: "Ana",
    imageUrl: null,
    attempts: [],
    previous: { date: "2026-12-16", value: 33 },
  },
  {
    playerId: "bea",
    name: "Bea",
    imageUrl: null,
    attempts: [30],
    previous: null,
  },
];

function sheet(sheetRows: SquadTestRow[] = rows) {
  return (
    <TestSheet
      date="2026-12-23"
      kind="CMJ"
      rows={sheetRows}
      sessionId="session-1"
      startsOpen
    />
  );
}

function field(name: string, attempt = 1): HTMLInputElement {
  return screen.getByRole("textbox", {
    name: `CMJ de ${name}, intento ${attempt}`,
  });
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
  stubs.plan.mockReset();
  stubs.plan.mockResolvedValue({ success: true });
  stubs.toastError.mockReset();
  stubs.save.mockReset();
  stubs.save.mockResolvedValue({ success: true });
});
afterEach(cleanup);

describe("session test sheet", () => {
  it("saves on Enter, moves to the next player and counts the result", async () => {
    render(sheet());
    screen.getByText("1 de 2 anotados");
    screen.getByText("Antes: 33,0 cm · 16 dic");

    type(field("Ana"), "34.2");
    await act(async () => {
      fireEvent.keyDown(field("Ana"), { key: "Enter" });
    });

    expect(document.activeElement).toBe(field("Bea"));
    expect(stubs.save.mock.calls).toEqual([
      [
        {
          sessionId: "session-1",
          date: "2026-12-23",
          playerId: "ana",
          kind: "CMJ",
          attempts: [34.2],
        },
      ],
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
      [
        {
          sessionId: "session-1",
          date: "2026-12-23",
          playerId: "bea",
          kind: "CMJ",
          attempts: [],
        },
      ],
    ]);
    expect(field("Bea").value).toBe("");
    screen.getByText("0 de 2 anotados");
  });

  it("keeps a failed value and retries it on blur or with the button", async () => {
    stubs.save
      .mockResolvedValueOnce({ success: false, error: "Sin conexión" })
      .mockRejectedValueOnce(new Error("offline"));
    const report = vi.spyOn(console, "error").mockReturnValue(undefined);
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
    expect(report).toHaveBeenCalledTimes(1);
    report.mockRestore();
  });

  it("keeps the draft and offers a retry when applying a blur save throws", async () => {
    const error = new Error("Could not apply saved attempts");
    const report = vi.spyOn(console, "error").mockReturnValue(undefined);
    const onSaved = vi.fn().mockImplementationOnce(() => {
      throw error;
    });
    try {
      render(
        <TestResultField
          date="2026-12-23"
          kind="CMJ"
          onSaved={onSaved}
          playerId="ana"
          playerName="Ana"
          previousValue={null}
          savedAttempts={[]}
          sessionId="session-1"
        />
      );

      type(field("Ana"), "34");
      await leave(field("Ana"));

      expect(report).toHaveBeenCalledWith(
        "Could not apply saved physical test result",
        error
      );
      const message = screen.getByText("No se pudo actualizar el resultado.");
      expect(field("Ana").getAttribute("aria-describedby")).toBe(message.id);
      expect(field("Ana").value).toBe("34");

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      });

      expect(onSaved.mock.calls).toEqual([[[34]], [[34]]]);
      screen.getByText("Guardado");
    } finally {
      report.mockRestore();
    }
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
      expect.objectContaining({ attempts: [35] })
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

    expect(stubs.save.mock.calls.map(([call]) => call.attempts)).toEqual([
      [31],
      [30],
    ]);
  });

  it("keeps what is being typed through a server refresh and shows other updates", () => {
    const view = render(sheet());
    type(field("Ana"), "3");

    view.rerender(sheet(rows.map((row) => ({ ...row, attempts: [41] }))));

    expect(field("Ana").value).toBe("3");
    expect(field("Bea").value).toBe("41,0");
  });

  it("links each player to their Tests tab and explains the attempts", () => {
    render(sheet());

    expect(
      screen.getByRole("link", { name: ANA_LINK }).getAttribute("href")
    ).toBe("/players/ana?tab=tests");
    screen.getByText(
      "Salto con contramovimiento, manos en la cadera. Anota hasta 3 intentos y se guarda la media. Con uno basta."
    );
  });

  it("saves each attempt as it is left and shows the mean", async () => {
    render(sheet());
    expect(field("Ana", 2).disabled).toBe(true);

    for (const [index, value] of ["34", "35,2", "33,1"].entries()) {
      type(field("Ana", index + 1), value);
    }
    await leave(field("Ana", 3));

    expect(stubs.save.mock.calls.map(([call]) => call.attempts)).toEqual([
      [34],
      [34, 35.2],
      [34, 35.2, 33.1],
    ]);
    screen.getByText("34,1 cm");
    screen.getByText("+1,1 cm");
  });

  it("closes the gap of a removed attempt once the player is left", async () => {
    render(sheet([{ ...rows[0], attempts: [34, 35, 36] }]));

    type(field("Ana", 2), "");
    await act(async () => field("Ana", 3).focus());
    expect(field("Ana", 3).value).toBe("36,0");
    await leave(field("Ana", 3));

    expect(stubs.save.mock.calls.map(([call]) => call.attempts)).toEqual([
      [34, 36],
    ]);
    expect([1, 2, 3].map((attempt) => field("Ana", attempt).value)).toEqual([
      "34,0",
      "36,0",
      "",
    ]);
  });

  it("marks only the attempt that is wrong", async () => {
    render(sheet());

    type(field("Ana"), "34");
    type(field("Ana", 2), "340");
    await leave(field("Ana", 2));

    expect(field("Ana").getAttribute("aria-invalid")).toBe("false");
    expect(field("Ana", 2).getAttribute("aria-invalid")).toBe("true");
    expect(stubs.save).toHaveBeenCalledTimes(1);
  });

  it("points to player creation when the team is empty", () => {
    render(sheet([]));

    expect(
      screen.getByRole("link", { name: "Añadir jugador" }).getAttribute("href")
    ).toBe("/players/new");
  });
});

const sheets: SessionTestSheet[] = [
  { kind: "CMJ", rows },
  {
    kind: "BODY_WEIGHT",
    rows: rows.map((row) => ({ ...row, attempts: [], previous: null })),
  },
];

function section(tests: Partial<SessionTests> = {}) {
  return (
    <SessionTestsSection
      sessionId="session-1"
      tests={{
        kinds: ["CMJ", "BODY_WEIGHT"],
        sheets,
        date: "2026-12-23",
        ...tests,
      }}
    />
  );
}

function press(name: string | RegExp) {
  return act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("session tests section", () => {
  it("opens only the first marked test", async () => {
    render(section());

    expect(
      screen
        .getByRole("button", { name: CMJ_TRIGGER })
        .getAttribute("aria-expanded")
    ).toBe("true");
    screen.getByText("Los resultados se guardan al escribirlos.");
    expect(screen.queryByRole("textbox", { name: "Peso de Ana" })).toBeNull();

    await press(WEIGHT_TRIGGER);
    screen.getByRole("textbox", { name: "Peso de Ana" });
  });

  it("keeps a failed value while its test is collapsed", async () => {
    stubs.save.mockResolvedValue({ success: false, error: "Sin conexión" });
    render(section());

    type(field("Ana"), "34");
    await leave(field("Ana"));
    await press(CMJ_TRIGGER);
    expect(screen.queryByRole("textbox")).toBeNull();
    await press(CMJ_TRIGGER);

    expect(field("Ana").value).toBe("34");
    screen.getByText("Sin conexión");
  });

  it("marks and unmarks a test with a single press", async () => {
    render(section());

    await press("Cooper");
    await press("CMJ");

    expect(stubs.plan.mock.calls).toEqual([
      [{ sessionId: "session-1", kind: "COOPER", planned: true }],
      [{ sessionId: "session-1", kind: "CMJ", planned: false }],
    ]);
    expect(stubs.toastError).not.toHaveBeenCalled();
  });

  it("shows why a test cannot be unmarked", async () => {
    stubs.plan.mockResolvedValue({
      success: false,
      error: "Borra antes sus resultados para quitar este test.",
    });
    render(section());

    await press("CMJ");

    expect(stubs.toastError).toHaveBeenCalledWith(
      "Borra antes sus resultados para quitar este test."
    );
    expect(
      screen.getByRole("button", { name: "CMJ" }).getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("reports a lost connection when marking", async () => {
    const report = vi.spyOn(console, "error").mockReturnValue(undefined);
    stubs.plan.mockRejectedValue(new Error("offline"));
    render(section());

    await press("Cooper");

    expect(stubs.toastError).toHaveBeenCalledWith(
      "No se pudo guardar. Revisa la conexión."
    );
    expect(report).toHaveBeenCalled();
    report.mockRestore();
  });

  it("asks to mark tests when none is marked", () => {
    render(section({ kinds: [], sheets: [] }));

    screen.getByText("Marca los tests que se hacen en esta sesión.");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("waits for the session's day before asking for results", () => {
    render(section({ sheets: null }));

    screen.getByText("Podrás anotar los resultados el día de la sesión.");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
