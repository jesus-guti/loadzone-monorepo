import { ScrollbarActivity } from "@repo/design-system/providers/scrollbar-activity";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.useFakeTimers();
  render(<ScrollbarActivity />);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.replaceChildren();
  delete document.documentElement.dataset.scrollbar;
});

const addScroller = () => {
  const scroller = document.createElement("div");
  Object.defineProperties(scroller, {
    clientHeight: { value: 100 },
    clientWidth: { value: 100 },
    scrollHeight: { value: 400 },
    scrollWidth: { value: 100 },
  });
  document.body.append(scroller);
  return scroller;
};

const movePointer = (target: HTMLElement, offsetX: number) => {
  const event = new MouseEvent("pointermove", { bubbles: true });
  Object.defineProperties(event, {
    offsetX: { value: offsetX },
    offsetY: { value: 50 },
  });
  fireEvent(target, event);
};

it("shows a scrolling element until it has been quiet for the whole delay", () => {
  const scroller = addScroller();

  fireEvent.scroll(scroller);
  expect(scroller.dataset.scrollbar).toBe("scrolling");

  vi.advanceTimersByTime(500);
  fireEvent.scroll(scroller);
  vi.advanceTimersByTime(799);
  expect(scroller.dataset.scrollbar).toBe("scrolling");

  vi.advanceTimersByTime(1);
  expect(scroller.dataset.scrollbar).toBe("idle");
});

it("holds the hover state while the pointer stays on the bar", () => {
  const scroller = addScroller();

  movePointer(scroller, 104);
  expect(scroller.dataset.scrollbar).toBe("hover");

  fireEvent.scroll(scroller);
  vi.advanceTimersByTime(800);
  expect(scroller.dataset.scrollbar).toBe("hover");

  movePointer(scroller, 50);
  expect(scroller.dataset.scrollbar).toBe("scrolling");

  vi.advanceTimersByTime(800);
  expect(scroller.dataset.scrollbar).toBe("idle");
});

it("releases a hovered bar when the pointer leaves the window", () => {
  const scroller = addScroller();

  movePointer(scroller, 104);
  fireEvent.pointerLeave(document.documentElement);
  expect(scroller.dataset.scrollbar).toBe("scrolling");

  vi.advanceTimersByTime(800);
  expect(scroller.dataset.scrollbar).toBe("idle");
});

it("marks the root element when the document scrolls", () => {
  fireEvent.scroll(document);
  expect(document.documentElement.dataset.scrollbar).toBe("scrolling");

  vi.advanceTimersByTime(800);
  expect(document.documentElement.dataset.scrollbar).toBe("idle");
});
