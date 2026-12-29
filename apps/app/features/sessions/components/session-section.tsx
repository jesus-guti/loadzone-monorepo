"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/design-system/components/collapsible";
import type { ReactElement, ReactNode } from "react";

export function SessionSection({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <Collapsible defaultOpen render={<section />}>
      <h3>
        <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between gap-2 border-border-secondary border-b text-left font-semibold text-base text-text-primary focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-ring">
          {title}
          <CaretDownIcon
            aria-hidden
            className="size-4 transition-transform duration-200 group-data-[panel-open]:rotate-180 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
      </h3>
      <CollapsibleContent keepMounted>
        <div className="flex flex-col gap-4 pt-3">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}
