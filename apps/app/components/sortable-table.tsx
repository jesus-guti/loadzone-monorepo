"use client";

import {
  ArrowDownIcon,
  ArrowsDownUpIcon,
  ArrowUpIcon,
} from "@phosphor-icons/react/ssr";
import { TableHead } from "@repo/design-system/components/table";
import { type ComponentProps, useState } from "react";

type SortValue = string | number | boolean | null;
type SortDirection = "ascending" | "descending";
type Sort<Key extends string> = {
  readonly key: Key;
  readonly direction: SortDirection;
};

const collator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});

function compare(a: SortValue, b: SortValue, direction: SortDirection): number {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  const delta =
    typeof a === "string" || typeof b === "string"
      ? collator.compare(String(a), String(b))
      : Number(a) - Number(b);
  return direction === "ascending" ? delta : -delta;
}

export function useSortedRows<Row, Key extends string>(
  rows: readonly Row[],
  value: (row: Row, key: Key) => SortValue
) {
  const [sort, setSort] = useState<Sort<Key> | null>(null);
  return {
    rows: sort
      ? [...rows].sort((a, b) =>
          compare(value(a, sort.key), value(b, sort.key), sort.direction)
        )
      : rows,
    sortProps(key: Key) {
      const direction = sort?.key === key ? sort.direction : undefined;
      return {
        direction,
        onSort: () =>
          setSort({
            key,
            direction: direction === "ascending" ? "descending" : "ascending",
          }),
      };
    },
  };
}

type SortableTableHeadProperties = ComponentProps<typeof TableHead> & {
  readonly direction: SortDirection | undefined;
  readonly onSort: () => void;
};

export function SortableTableHead({
  children,
  direction,
  onSort,
  ...props
}: SortableTableHeadProperties) {
  const Icon = direction
    ? { ascending: ArrowUpIcon, descending: ArrowDownIcon }[direction]
    : ArrowsDownUpIcon;
  return (
    <TableHead aria-sort={direction} {...props}>
      <button
        className="inline-flex items-center gap-1 py-2 text-left hover:text-brand"
        onClick={onSort}
        type="button"
      >
        {children}
        <Icon aria-hidden className="size-4 shrink-0" />
      </button>
    </TableHead>
  );
}
