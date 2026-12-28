import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/design-system/components/table";
import Link from "next/link";
import { SortableTableHead, useSortedRows } from "@/components/sortable-table";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessColumn } from "@/lib/wellness-columns";
import type { WellnessLimits } from "@/lib/wellness-limits";
import { WellnessResult } from "./team-wellness-comparison-metrics";
import { columnValue, getLatestEntry } from "./team-wellness-workspace.utils";

export function TeamWellnessComparisonTable({
  players,
  columns,
  wellnessLimits,
}: {
  readonly players: TeamWellnessPlayer[];
  readonly columns: readonly WellnessColumn[];
  readonly wellnessLimits?: WellnessLimits | null;
}) {
  const { rows, sortProps } = useSortedRows(players, (player, key: string) => {
    const column = columns.find((candidate) => candidate.key === key);
    return column ? columnValue(getLatestEntry(player), column) : player.name;
  });
  const pre = columns.filter((column) => column.form === "PRE").length;
  const post = columns.length - pre;
  return (
    <Table>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          <SortableTableHead rowSpan={2} {...sortProps("name")}>
            Jugador
          </SortableTableHead>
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
          {columns.map((column) => (
            <SortableTableHead key={column.key} {...sortProps(column.key)}>
              {column.label}
            </SortableTableHead>
          ))}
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
