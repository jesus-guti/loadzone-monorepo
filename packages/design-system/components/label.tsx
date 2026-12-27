"use client";

import { cn } from "@repo/design-system/lib/utils";
import type * as React from "react";

function Label({
  children,
  className,
  htmlFor,
  ...props
}: React.ComponentProps<"label">) {
  return (
    <label
      className={cn(
        "flex select-none items-center gap-2 font-medium text-[10px]! text-text-secondary uppercase leading-none tracking-wide peer-disabled:cursor-not-allowed peer-disabled:opacity-50 group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50",
        className
      )}
      data-slot="label"
      htmlFor={htmlFor}
      {...props}
    >
      {children}
    </label>
  );
}

export { Label };
