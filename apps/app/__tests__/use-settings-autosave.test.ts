import { toast } from "@repo/design-system/components/sonner";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSettingsAutosave } from "@/features/settings/hooks/use-settings-autosave";

vi.mock("@repo/design-system/components/sonner", () => ({
  toast: { error: vi.fn() },
}));

function mount() {
  return renderHook(useSettingsAutosave, {
    initialProps: { teamId: "a", routeKey: "wellness" },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const write = vi.fn(async () => ({ success: true }));

it.each([299, 300])("writes once with blur at %i ms", async (ms) => {
  const { result } = mount();
  result.current.saveDebounced("energy", write);
  await vi.advanceTimersByTimeAsync(ms);
  expect(write).toHaveBeenCalledTimes(ms === 300 ? 1 : 0);
  await result.current.flushDebounced("energy");
  expect(write).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(300);
  expect(write).toHaveBeenCalledTimes(1);
});

it("ignores unchanged blur", async () => {
  await mount().result.current.flushDebounced("energy");
  expect(write).not.toHaveBeenCalled();
});

it("restarts the timer with the replacement edit", async () => {
  const { result } = mount();
  const replacement = vi.fn(async () => ({ success: true }));
  result.current.saveDebounced("energy", write);
  await vi.advanceTimersByTimeAsync(299);
  result.current.saveDebounced("energy", replacement);
  await vi.advanceTimersByTimeAsync(299);
  expect(replacement).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(replacement).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

it.each([
  "team switch",
  "route switch",
  "unmount",
])("drops pending writes and stale errors on %s", async (action) => {
  const { result, rerender, unmount } = mount();
  const completion = result.current.saveImmediate(async () => ({
    success: false,
  }));
  result.current.saveDebounced("energy", write);
  if (action === "team switch") {
    rerender({ teamId: "b", routeKey: "wellness" });
  } else if (action === "route switch") {
    rerender({ teamId: "a", routeKey: "questionnaires" });
  } else {
    unmount();
  }
  await completion;
  await vi.advanceTimersByTimeAsync(300);
  expect(write).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
});

it("reports a rejected request once", async () => {
  const { result } = mount();
  result.current.saveDebounced(
    "energy",
    vi.fn().mockRejectedValue(new Error("offline"))
  );
  await vi.advanceTimersByTimeAsync(300);
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    "No se pudo guardar el cambio."
  );
});

it("reports a server failure once and allows a later save", async () => {
  const { result } = mount();
  const save = vi
    .fn()
    .mockResolvedValueOnce({ success: false, error: "No autorizado." })
    .mockResolvedValueOnce({ success: true });

  await result.current.saveImmediate(save);
  expect(toast.error).toHaveBeenCalledExactlyOnceWith("No autorizado.");

  await result.current.saveImmediate(save);
  expect(save).toHaveBeenCalledTimes(2);
  expect(toast.error).toHaveBeenCalledTimes(1);
});
