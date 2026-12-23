import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@repo/design-system/components/carousel";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("exposes a named carousel, named slide groups and keyboard navigation", () => {
  vi.stubGlobal("matchMedia", vi.fn());
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(300);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute("aria-label") === "Segunda" ? 300 : 0;
    }
  );
  render(
    <Carousel
      aria-label="Opiniones"
      opts={{ containScroll: false, watchResize: false, watchSlides: false }}
    >
      <CarouselContent>
        <CarouselItem aria-label="Primera">First quote</CarouselItem>
        <CarouselItem aria-label="Segunda">Second quote</CarouselItem>
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
    </Carousel>
  );

  const region = screen.getByRole("region", { name: "Opiniones" });
  expect(region.getAttribute("aria-roledescription")).toBe("carousel");
  const carousel = within(region);
  for (const [name, content] of [
    ["Primera", "First quote"],
    ["Segunda", "Second quote"],
  ]) {
    const slide = carousel.getByRole("group", { name });
    expect(slide.getAttribute("aria-roledescription")).toBe("slide");
    expect(slide.textContent).toBe(content);
  }

  const next = carousel.getByRole<HTMLButtonElement>("button", {
    name: "Next slide",
  });
  const previous = carousel.getByRole<HTMLButtonElement>("button", {
    name: "Previous slide",
  });
  expect(previous.disabled).toBe(true);
  expect(next.disabled).toBe(false);
  next.focus();
  expect(document.activeElement).toBe(next);
  expect(fireEvent.keyDown(next, { key: "ArrowRight" })).toBe(false);
  expect(next.disabled).toBe(true);
  expect(previous.disabled).toBe(false);
  previous.focus();
  expect(document.activeElement).toBe(previous);
  expect(fireEvent.keyDown(previous, { key: "ArrowLeft" })).toBe(false);
  expect(next.disabled).toBe(false);
  expect(previous.disabled).toBe(true);
});
