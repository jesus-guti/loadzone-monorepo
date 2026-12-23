import dictionary from "@repo/internationalization/dictionaries/en.json";
import { act, cleanup, render, screen } from "@testing-library/react";
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Cases } from "../app/[locale]/(home)/components/cases";
import { Testimonials } from "../app/[locale]/(home)/components/testimonials";

function createCarouselApi() {
  let selected = 0;
  return {
    selectedScrollSnap: () => selected,
    scrollSnapList: () => [0, 1],
    scrollNext: vi.fn(() => {
      selected += 1;
    }),
    scrollTo: vi.fn((index: number) => {
      selected = index;
    }),
  };
}

type TestCarouselApi = ReturnType<typeof createCarouselApi>;

let carouselApi: TestCarouselApi;

vi.mock("@repo/design-system/components/carousel", () => ({
  Carousel: ({
    children,
    setApi,
  }: {
    children: ReactNode;
    setApi: (api: TestCarouselApi) => void;
  }) => {
    const api = carouselApi;
    useEffect(() => {
      setApi(api);
    }, [api, setApi]);
    return children;
  },
  CarouselContent: ({ children }: { children: ReactNode }) => children,
  CarouselItem: ({ children }: { children: ReactNode }) => children,
}));

beforeEach(() => {
  vi.useFakeTimers();
  carouselApi = createCarouselApi();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const logoLabel = /^Logo /;

it("keeps all 15 case placeholders in their displayed order", () => {
  render(<Cases dictionary={dictionary} />);
  expect(
    screen.getAllByText(logoLabel).map((logo) => logo.textContent)
  ).toEqual(Array.from({ length: 15 }, (_, index) => `Logo ${index + 1}`));
});

describe.each([
  { name: "Cases", Component: Cases, interval: 1000 },
  { name: "Testimonials", Component: Testimonials, interval: 4000 },
])("$name autoplay", ({ Component, interval }) => {
  it("keeps advancing and wraps after the last slide", async () => {
    render(<Component dictionary={dictionary} />);
    await act(() => {
      vi.advanceTimersByTime(interval);
    });
    expect(carouselApi.scrollNext).toHaveBeenCalledOnce();
    await act(() => {
      vi.advanceTimersByTime(interval);
    });
    expect(carouselApi.scrollTo).toHaveBeenCalledWith(0);
    await act(() => {
      vi.advanceTimersByTime(interval);
    });
    expect(carouselApi.scrollNext).toHaveBeenCalledTimes(2);
  });

  it("clears the old API's timer when a new API replaces it", async () => {
    const previousApi = carouselApi;
    const { rerender } = render(<Component dictionary={dictionary} />);
    await act(() => {
      vi.advanceTimersByTime(interval / 2);
    });
    carouselApi = createCarouselApi();
    rerender(<Component dictionary={dictionary} />);

    await act(() => {
      vi.advanceTimersByTime(interval / 2);
    });
    expect(previousApi.scrollNext).not.toHaveBeenCalled();
    expect(carouselApi.scrollNext).not.toHaveBeenCalled();
    await act(() => {
      vi.advanceTimersByTime(interval / 2);
    });
    expect(carouselApi.scrollNext).toHaveBeenCalledOnce();
  });

  it("clears autoplay on unmount", async () => {
    const { unmount } = render(<Component dictionary={dictionary} />);
    unmount();
    await act(() => {
      vi.advanceTimersByTime(interval);
    });
    expect(carouselApi.scrollNext).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
