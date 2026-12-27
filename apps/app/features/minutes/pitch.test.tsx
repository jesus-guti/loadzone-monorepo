import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FORMATIONS } from "./derive";
import { toSlots } from "./lineup";
import { Pitch, type PlayerChip } from "./pitch";

afterEach(() => {
  cleanup();
});

const face: PlayerChip = {
  label: "Ana G.",
  detail: "95'",
  imageUrl: "https://example.test/ana.jpg",
  initials: "AG",
};

const noop = (): void => {
  /* intentionally empty */
};

function renderPitch(imageUrl: string | null): void {
  render(
    <Pitch
      chip={() => ({ ...face, imageUrl })}
      formation="F_4_3_3"
      onSlot={noop}
      selectedId={null}
      slots={toSlots(["p1"], new Set(["p1"]))}
    />
  );
}

describe("Pitch", () => {
  it("paints the photo when the player has an imageUrl", () => {
    renderPitch("https://example.test/ana.jpg");
    const button = screen.getByRole("button", {
      name: "Puesto 1, Ana G., 95'",
    });
    expect(button.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.test/ana.jpg"
    );
    expect(button.textContent).not.toContain("AG");
  });

  it("paints initials when the player has no imageUrl", () => {
    renderPitch(null);
    const button = screen.getByRole("button", {
      name: "Puesto 1, Ana G., 95'",
    });
    expect(button.querySelector("img")).toBeNull();
    expect(button.textContent).toContain("AG");
  });

  it("replaces a broken remote portrait with initials and keeps the slot name", () => {
    renderPitch("https://example.test/ana.jpg");
    const button = screen.getByRole("button", {
      name: "Puesto 1, Ana G., 95'",
    });
    const portrait = button.querySelector("img");
    if (!portrait) {
      throw new Error("Missing portrait");
    }
    expect(portrait.alt).toBe("");
    fireEvent.error(portrait);
    expect(button.querySelector("img")).toBeNull();
    expect(button.textContent).toContain("AG");
    expect(screen.getByRole("button", { name: "Puesto 1, Ana G., 95'" })).toBe(
      button
    );
  });

  it("draws eleven posts for every formation and still chooses a post", () => {
    const onSlot = vi.fn();
    for (const formation of FORMATIONS) {
      const view = render(
        <Pitch
          chip={() => face}
          formation={formation}
          onSlot={onSlot}
          selectedId={null}
          slots={toSlots([], new Set())}
        />
      );
      expect(screen.getAllByRole("button")).toHaveLength(11);
      view.unmount();
    }
    render(
      <Pitch
        chip={() => face}
        formation="F_4_3_3"
        onSlot={onSlot}
        selectedId={null}
        slots={toSlots([], new Set())}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Puesto 3, libre" }));
    expect(onSlot).toHaveBeenCalledWith(2);
  });
});
