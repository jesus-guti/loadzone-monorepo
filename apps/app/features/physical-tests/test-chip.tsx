"use client";

import { CheckIcon } from "@phosphor-icons/react";
import {
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { Button } from "@repo/design-system/components/button";

/** One test to pick, at the density of the session sheet. */
export function TestChip({
  kind,
  selected,
  onClick,
}: {
  readonly kind: PhysicalTestKind;
  readonly selected: boolean;
  readonly onClick: () => void;
}): React.JSX.Element {
  return (
    <Button
      aria-pressed={selected}
      className="h-9 md:h-8"
      onClick={onClick}
      type="button"
      variant={selected ? "default" : "outline"}
    >
      {selected ? (
        <CheckIcon aria-hidden className="size-3.5" weight="bold" />
      ) : null}
      {PHYSICAL_TESTS[kind].label}
    </Button>
  );
}
