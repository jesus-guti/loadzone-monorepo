"use client";

import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
} from "@repo/design-system/components/carousel";
import type { Dictionary } from "@repo/internationalization";
import { useState } from "react";
import { useCarouselAutoplay } from "./use-carousel-autoplay";

const casePlaceholders = Array.from(
  { length: 15 },
  (_, index) => `Logo ${index + 1}`
);

type CasesProps = {
  dictionary: Dictionary;
};

export const Cases = ({ dictionary }: CasesProps) => {
  const [api, setApi] = useState<CarouselApi>();
  useCarouselAutoplay(api, 1000);

  return (
    <div className="w-full py-20 lg:py-40">
      <div className="container mx-auto">
        <div className="flex flex-col gap-10">
          <h2 className="text-left font-regular text-xl tracking-tighter md:text-5xl lg:max-w-xl">
            {dictionary.web.home.cases.title}
          </h2>
          <Carousel
            aria-label={dictionary.web.home.cases.title}
            className="w-full"
            setApi={setApi}
          >
            <CarouselContent>
              {casePlaceholders.map((label) => (
                <CarouselItem
                  aria-label={label}
                  className="basis-1/4 lg:basis-1/6"
                  key={label}
                >
                  <div className="flex aspect-square items-center justify-center rounded-md bg-muted p-6">
                    <span className="text-sm">{label}</span>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>
        </div>
      </div>
    </div>
  );
};
