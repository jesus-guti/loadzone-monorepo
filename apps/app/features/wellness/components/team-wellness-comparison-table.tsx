import {
  ArrowDownIcon,
  ArrowsDownUpIcon,
  ArrowUpIcon,
} from "@phosphor-icons/react/ssr";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import Link from "next/link";
import { useState } from "react";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessColumn, WellnessValue } from "@/lib/wellness-columns";
import type { WellnessLimits } from "@/lib/wellness-limits";
import { WellnessResult } from "./team-wellness-comparison-metrics";
import { columnValue, getLatestEntry } from "./team-wellness-workspace.utils";

type Sort = { key: string; direction: "ascending" | "descending" };
const collator = new Intl.Collator("es", {
  numeric: true,
  sensitivity: "base",
});
function compare(
  a: WellnessValue,
  b: WellnessValue,
  direction: Sort["direction"]
) {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  const delta =
    typeof a === "string" || typeof b === "string"
      ? collator.compare(String(a), String(b))
      : Number(a) - Number(b);
  return direction === "ascending" ? delta : -delta;
}

export function TeamWellnessComparisonTable({
  players,
  columns,
  wellnessLimits,
}: {
  readonly players: TeamWellnessPlayer[];
  readonly columns: readonly WellnessColumn[];
  readonly wellnessLimits?: WellnessLimits | null;
}) {
  const [sort, setSort] = useState<Sort | null>(null);
  const selected = columns.find((column) => column.key === sort?.key);
  const value = (player: TeamWellnessPlayer) =>
    selected ? columnValue(getLatestEntry(player), selected) : player.name;
  const rows = sort
    ? [...players].sort((a, b) => compare(value(a), value(b), sort.direction))
    : players;
  function heading(key: string, label: string) {
    const direction = sort?.key === key ? sort.direction : undefined;
    const Icon = direction
      ? { ascending: ArrowUpIcon, descending: ArrowDownIcon }[direction]
      : ArrowsDownUpIcon;
    return (
      <TableHead
        aria-sort={direction}
        key={key}
        rowSpan={key === "name" ? 2 : 1}
      >
        <button
          className="flex items-center gap-1 py-2 text-left hover:text-brand"
          onClick={() =>
            setSort({
              key,
              direction: direction === "ascending" ? "descending" : "ascending",
            })
          }
          type="button"
        >
          {label}
          <Icon aria-hidden className="size-4 shrink-0" />
        </button>
      </TableHead>
    );
  }
  const pre = columns.filter((column) => column.form === "PRE").length;
  const post = columns.length - pre;
  return (
    <Table>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          {heading("name", "Jugador")}
          {pre > 0 && (
            <TableHead className="text-center" colSpan={pre}>
              Pre sesión
            </TableHead>
          )}
          {post > 0 && (
            <TableHead className="text-center" colSpan={post}>
              Post sesión
            </TableHead>
          )}
        </TableRow>
        <TableRow className="border-0 hover:bg-transparent">
          {columns.map((column) => heading(column.key, column.label))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((player) => (
          <TableRow
            className="border-0 hover:bg-bg-secondary/40"
            key={player.id}
          >
            <TableCell className="py-2">
              <Link
                className="font-medium text-text-primary hover:text-brand"
                href={`/players/${player.id}`}
              >
                {player.name}
              </Link>
            </TableCell>
            {columns.map((column) => (
              <TableCell className="py-2" key={column.key}>
                <WellnessResult
                  column={column}
                  limits={wellnessLimits}
                  value={columnValue(getLatestEntry(player), column)}
                  view="table"
                />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
