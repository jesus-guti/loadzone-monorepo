import type { CarouselApi } from "@repo/design-system/components/carousel";
import { useEffect } from "react";

export function useCarouselAutoplay(api: CarouselApi, intervalMs: number) {
  useEffect(() => {
    if (!api) {
      return;
    }

    const timer = setInterval(() => {
      if (api.selectedScrollSnap() + 1 === api.scrollSnapList().length) {
        api.scrollTo(0);
      } else {
        api.scrollNext();
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [api, intervalMs]);
}
