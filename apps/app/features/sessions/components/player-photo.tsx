"use client";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/design-system/components/popover";
import type { ReactElement } from "react";
import { initials } from "@/features/minutes/lineup";

/** A popover, not a tooltip: a tooltip never opens on touch. */
export function PlayerPhoto({
  name,
  imageUrl,
}: {
  readonly name: string;
  readonly imageUrl: string | null;
}): ReactElement {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={name}
        className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        delay={100}
        openOnHover
      >
        <Avatar>
          {imageUrl ? <AvatarImage alt="" src={imageUrl} /> : null}
          <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
        </Avatar>
      </PopoverTrigger>
      <PopoverContent
        className="w-fit bg-foreground px-3 py-1.5 text-background text-xs"
        initialFocus={false}
        side="top"
      >
        {name}
      </PopoverContent>
    </Popover>
  );
}
