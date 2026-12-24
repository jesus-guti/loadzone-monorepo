import { metricItem } from "@repo/database/check-in-questionnaire";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { QuestionnaireBuilder } from "@/features/settings/components/questionnaire-builder";

const { publish } = vi.hoisted(() => ({ publish: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/settings/actions/check-in-questionnaire-actions", () => ({
  publishCheckInQuestionnaire: publish,
}));

const sleepHoursMetric = /Horas de sueño/;

afterEach(cleanup);

function renderBuilder() {
  render(
    <QuestionnaireBuilder
      liveDraft={{ PRE: [metricItem("energy")], POST: [] }}
      liveNumber={1}
      versions={[]}
    />
  );
}

/** The only phone outside a dialog, or the dialog's while one is open. */
function phone() {
  return within(
    screen.getByRole("figure", { name: "Vista previa en el móvil" })
  );
}

function type(name: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name }), {
    target: { value },
  });
}

/** Opens the nth select of the editor; a closing popup hides it for a tick. */
async function choose(select: number, option: string) {
  const trigger = await waitFor(() => {
    const found = screen.getAllByRole("combobox")[select];
    expect(found).toBeDefined();
    return found;
  });
  fireEvent.click(trigger);
  const item = await screen.findByRole("option", { name: option });
  // The select ignores a mouse click that did not start on the item.
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

function addQuestion() {
  fireEvent.click(screen.getByRole("button", { name: "Añadir pregunta" }));
}

it("shows the question being typed, after the existing ones", () => {
  renderBuilder();
  addQuestion();
  expect(phone().getByRole("heading", { name: "Tu pregunta" })).toBeDefined();

  type("Pregunta", "¿Con ganas de entrenar?");

  expect(
    phone().getByRole("heading", { name: "¿Con ganas de entrenar?" })
  ).toBeDefined();
  expect(phone().getByText("Pregunta 2")).toBeDefined();
});

it("shows the player wording of a metric until the staff renames it", () => {
  renderBuilder();
  expect(
    phone().getByRole("heading", { name: "¿Cómo está tu energía?" })
  ).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  type("Texto que ve el jugador", "¿Cuánta chispa tienes?");

  expect(
    phone().getByRole("heading", { name: "¿Cuánta chispa tienes?" })
  ).toBeDefined();
});

it("previews a metric on focus before it is added", () => {
  renderBuilder();
  addQuestion();
  fireEvent.click(screen.getByRole("button", { name: "Métrica LoadZone" }));
  expect(
    phone().getByText("Elige una métrica para ver cómo queda.")
  ).toBeDefined();

  fireEvent.focus(screen.getByRole("button", { name: sleepHoursMetric }));

  expect(
    phone().getByRole("heading", { name: "¿Horas de sueño?" })
  ).toBeDefined();
});

it("explains an unusable scale range on the phone instead of the form", () => {
  renderBuilder();
  addQuestion();

  fireEvent.change(screen.getByRole("spinbutton", { name: "Hasta" }), {
    target: { value: "1000000000" },
  });

  expect(
    phone().getByText("La escala debe tener entre 2 y 11 valores.")
  ).toBeDefined();
  expect(phone().queryByRole("heading")).toBeNull();
});

it("offers the colour scale with prefilled, editable texts", async () => {
  renderBuilder();
  addQuestion();

  await choose(0, "Iconos");
  await choose(1, "Escala de color");

  expect(phone().getByText("Muy insatisfecho")).toBeDefined();
  expect(phone().getByText("Muy satisfecho")).toBeDefined();
  expect(screen.queryByRole("textbox", { name: "Etiqueta inicio" })).toBeNull();

  type("Texto del valor 3", "Ni fu ni fa");
  expect(phone().queryByText("Ni fu ni fa")).toBeNull();
  fireEvent.click(phone().getByRole("button", { name: "3" }));

  expect(phone().getByText("Ni fu ni fa")).toBeDefined();
});

it("can be answered and submitted without publishing anything", () => {
  renderBuilder();

  fireEvent.click(phone().getByRole("button", { name: "4" }));
  fireEvent.click(phone().getByRole("button", { name: "Guardar" }));

  expect(publish).not.toHaveBeenCalled();
  expect(phone().getByRole("button", { name: "Guardar" })).toBeDefined();
});
