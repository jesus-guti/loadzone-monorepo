import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveSharedMinutes } from "./actions";
import { MinutesEditor } from "./minutes-editor";

vi.mock("./actions", () => ({
  saveMatchLineup: vi.fn(),
  saveSharedMinutes: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const players = [
  { id: "p1", name: "Ana García", imageUrl: null },
  { id: "p2", name: "Luis Pérez", imageUrl: null },
];

const AVISAR_RE = /Avisar a partir de las/;
const ANA_RE = /Ana G\./;
const LUIS_RE = /Luis P\./;

describe("MinutesEditor", () => {
  it("does not offer stoppage, extra time, or a prompt hour on a match", () => {
    render(
      <MinutesEditor
        initialBench={["p2"]}
        initialFormation="F_4_4_2"
        initialStarters={["p1"]}
        initialSubs={[]}
        isMatch
        players={players}
        sessionId="session-1"
        sharedMinutes={null}
        startsAt="2020-01-01T12:00:00.000Z"
        timeZone="Europe/Madrid"
      />
    );

    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
    expect(screen.queryByText("Descuento")).toBeNull();
    expect(screen.queryByText("Prórroga")).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar hora" })).toBeNull();
    expect(screen.queryByText(AVISAR_RE)).toBeNull();
  });

  it("shows the photo on a starter who has one and initials on one who does not", () => {
    render(
      <MinutesEditor
        initialBench={[]}
        initialFormation="F_4_3_3"
        initialStarters={["p1", "p2"]}
        initialSubs={[]}
        isMatch
        players={[
          {
            id: "p1",
            name: "Ana García",
            imageUrl: "https://example.test/ana.jpg",
          },
          { id: "p2", name: "Luis Pérez", imageUrl: null },
        ]}
        sessionId="session-3"
        sharedMinutes={null}
        startsAt="2020-01-01T12:00:00.000Z"
        timeZone="Europe/Madrid"
      />
    );

    const ana = screen.getByRole("button", { name: ANA_RE });
    expect(ana.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.test/ana.jpg"
    );
    const luis = screen.getByRole("button", { name: LUIS_RE });
    expect(luis.querySelector("img")).toBeNull();
    expect(luis.textContent).toContain("LP");
  });

  it("does not offer a prompt hour on a training", () => {
    render(
      <MinutesEditor
        initialBench={[]}
        initialFormation="F_4_4_2"
        initialStarters={[]}
        initialSubs={[]}
        isMatch={false}
        players={players}
        sessionId="session-2"
        sharedMinutes={80}
        startsAt="2020-01-01T12:00:00.000Z"
        timeZone="Europe/Madrid"
      />
    );

    expect(
      screen.getByRole("button", { name: "Guardar minutos" })
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar hora" })).toBeNull();
  });
});

it.each([
  "rejected request",
  "server failure",
])("keeps the edited training minutes available after a %s", async (failure) => {
  const save = vi.mocked(saveSharedMinutes);
  if (failure === "rejected request") {
    save.mockRejectedValueOnce(new Error("offline"));
  } else {
    save.mockResolvedValueOnce({ success: false, error: "Minutos no válidos" });
  }
  save.mockResolvedValueOnce({ success: true });
  render(
    <MinutesEditor
      initialBench={[]}
      initialFormation="F_4_4_2"
      initialStarters={[]}
      initialSubs={[]}
      isMatch={false}
      players={players}
      sessionId="session-2"
      sharedMinutes={80}
      startsAt="2020-01-01T12:00:00.000Z"
      timeZone="Europe/Madrid"
    />
  );
  const input = screen.getByRole("spinbutton");
  const button = screen.getByRole("button", { name: "Guardar minutos" });
  fireEvent.change(input, { target: { value: "85" } });
  fireEvent.click(button);
  expect(button.hasAttribute("disabled")).toBe(true);

  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));

  expect(input).toHaveProperty("value", "85");
  expect(
    screen.getAllByText(
      failure === "rejected request"
        ? "No se pudieron guardar los minutos. Vuelve a intentarlo."
        : "Minutos no válidos"
    )
  ).toHaveLength(1);
  fireEvent.click(button);
  await waitFor(() =>
    expect(screen.getByText("Minutos guardados")).toBeTruthy()
  );
  expect(save).toHaveBeenLastCalledWith({
    sessionId: "session-2",
    sharedMinutes: 85,
  });
});
