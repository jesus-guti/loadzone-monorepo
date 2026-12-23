import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CopyTokenButton } from "@/features/players/components/copy-token-button";
import { UI_FEEDBACK_TIMEOUT_MS } from "@/lib/durations";

vi.mock("@repo/design-system/components/sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const writeText = vi.fn<(text: string) => Promise<void>>();
const clipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard"
);

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  if (clipboardDescriptor) {
    Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

describe("CopyTokenButton feedback", () => {
  it("keeps the confirmation visible for a full delay after the latest copy", async () => {
    render(<CopyTokenButton token="player-token" />);
    const button = screen.getByRole("button", { name: "Copiar enlace" });

    await act(async () => {
      fireEvent.click(button);
    });
    const halfway = UI_FEEDBACK_TIMEOUT_MS / 2;
    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    expect(button.querySelector(".text-brand")).not.toBeNull();

    await act(() => {
      vi.advanceTimersByTime(halfway);
    });
    expect(button.querySelector(".text-brand")).toBeNull();
  });

  it("cancels the feedback timer on unmount", async () => {
    const { unmount } = render(<CopyTokenButton token="player-token" />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copiar enlace" }));
    });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not start feedback when the clipboard resolves after unmount", async () => {
    let completeCopy: () => void = () => {
      throw new Error("Clipboard write has not started");
    };
    writeText.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        completeCopy = resolve;
      })
    );
    const { unmount } = render(<CopyTokenButton token="player-token" />);
    fireEvent.click(screen.getByRole("button", { name: "Copiar enlace" }));
    unmount();
    await act(async () => {
      completeCopy();
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
