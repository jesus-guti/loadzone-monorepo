import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CloseInjuryDialog } from "@/features/injuries/components/close-injury-dialog";
import { InjuryLogForm } from "@/features/injuries/components/injury-log-form";
import type { InjuryListItem } from "@/features/injuries/types";

const { closeInjury, updateInjury, toast } = vi.hoisted(() => ({
  closeInjury: vi.fn(),
  updateInjury: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@repo/design-system/components/sonner", () => ({ toast }));
vi.mock("@/features/injuries/actions/injury-actions", () => ({
  closeInjury,
  createInjury: vi.fn(),
  updateInjury,
}));
vi.mock("@/features/injuries/components/body-map", () => ({
  BodyMap: () => null,
}));
vi.mock("@/components/date-picker", () => ({
  DatePicker: ({
    id,
    name,
    onChange,
    value,
  }: {
    id: string;
    name: string;
    onChange: (value: string) => void;
    value: string;
  }) => (
    <input
      id={id}
      name={name}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    />
  ),
}));

const endDateLabel = /Fecha de fin/;
const secondInjuryDescription = /Partido/;
const today = "2026-12-23";
const firstInjury: InjuryListItem = {
  id: "first-injury",
  startDate: "2026-12-10",
  endDate: null,
  cause: "Entrenamiento",
  regionDetail: null,
  regionIds: ["KNEE_L"],
  regionLabels: ["Rodilla izquierda"],
};
const secondInjury: InjuryListItem = {
  ...firstInjury,
  id: "second-injury",
  startDate: "2026-12-13",
  cause: "Partido",
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function submit(name: string) {
  const button = screen.getByRole<HTMLButtonElement>("button", { name });
  const form = button.form;
  if (!form) {
    throw new Error("Missing form for submit button");
  }
  await act(async () => {
    fireEvent.submit(form);
  });
}

it("starts a different injury with a clean close dialog after success", async () => {
  closeInjury.mockResolvedValue({ success: true });
  const onOpenChange = vi.fn();
  const { rerender } = render(
    <CloseInjuryDialog
      injury={firstInjury}
      onOpenChange={onOpenChange}
      open
      todayCivil={today}
    />
  );

  fireEvent.change(screen.getByLabelText(endDateLabel), {
    target: { value: "2026-12-20" },
  });
  await submit("Confirmar");
  expect(onOpenChange).toHaveBeenCalledWith(false);

  rerender(
    <CloseInjuryDialog
      injury={null}
      onOpenChange={onOpenChange}
      open={false}
      todayCivil={today}
    />
  );
  rerender(
    <CloseInjuryDialog
      injury={secondInjury}
      onOpenChange={(open) => onOpenChange(open)}
      open
      todayCivil={today}
    />
  );

  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(endDateLabel).value).toBe(
    today
  );
  expect(screen.getByText(secondInjuryDescription)).toBeTruthy();
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it("reports a close failure once even when the callback changes, then allows a retry", async () => {
  closeInjury.mockResolvedValue({
    success: false,
    error: "No se pudo dar de alta",
  });
  const props = { injury: firstInjury, todayCivil: today, open: true };
  const { rerender } = render(
    <CloseInjuryDialog {...props} onOpenChange={vi.fn()} />
  );
  const endDate = screen.getByLabelText(endDateLabel);
  fireEvent.change(endDate, { target: { value: "2026-12-20" } });
  endDate.focus();
  await submit("Confirmar");

  rerender(<CloseInjuryDialog {...props} onOpenChange={vi.fn()} />);

  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(endDate);
  closeInjury.mockResolvedValue({ success: true });
  await submit("Confirmar");
  expect(closeInjury).toHaveBeenCalledTimes(2);
  expect(toast.success).toHaveBeenCalledTimes(1);
});

it("reports an edit success once even when the callback changes", async () => {
  updateInjury.mockResolvedValue({ success: true });
  const props = {
    initial: firstInjury,
    mode: "edit" as const,
    onCancel: vi.fn(),
    playerId: "player",
    todayCivil: today,
  };
  const onSuccess = vi.fn();
  const { rerender } = render(
    <InjuryLogForm {...props} onSuccess={onSuccess} />
  );
  await submit("Guardar lesión");

  const newOnSuccess = vi.fn();
  rerender(<InjuryLogForm {...props} onSuccess={newOnSuccess} />);

  expect(onSuccess).toHaveBeenCalledTimes(1);
  expect(newOnSuccess).toHaveBeenCalledTimes(0);
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Lesión actualizada");
});

it("reports each submission once when saving the same injury twice", async () => {
  updateInjury.mockResolvedValue({ success: true });
  const onSuccess = vi.fn();
  render(
    <InjuryLogForm
      initial={firstInjury}
      mode="edit"
      onCancel={vi.fn()}
      onSuccess={onSuccess}
      playerId="player"
      todayCivil={today}
    />
  );
  await submit("Guardar lesión");
  await submit("Guardar lesión");
  expect(toast.success.mock.calls).toEqual([
    ["Lesión actualizada"],
    ["Lesión actualizada"],
  ]);
  expect(onSuccess).toHaveBeenCalledTimes(2);
});

it("retains the close date after a transport failure", async () => {
  closeInjury
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ success: true });
  render(
    <CloseInjuryDialog
      injury={firstInjury}
      onOpenChange={vi.fn()}
      open
      todayCivil={today}
    />
  );
  fireEvent.change(screen.getByLabelText(endDateLabel), {
    target: { value: "2026-12-20" },
  });
  await submit("Confirmar");
  expect(toast.error).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText<HTMLInputElement>(endDateLabel).value).toBe(
    "2026-12-20"
  );
  await submit("Confirmar");
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Lesión dada de alta");
});
