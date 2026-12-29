"use client";

import {
  CaretLeftIcon,
  CaretRightIcon,
  DownloadSimpleIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@repo/design-system/components/dialog";
import { useState } from "react";
import { buildCargaCsvFilename, formatCargaMicrocycleCsv } from "./carga-csv";
import { compareMicrocycle } from "./comparison";
import { ComparisonTable } from "./comparison-table";
import { MicrocycleChart } from "./microcycle-chart";
import { type MicrocycleSheet, openingMicrocycle } from "./microcycles";

function downloadCsvFile(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function MicrocycleComparisonView({
  sheet,
  today,
}: {
  readonly sheet: MicrocycleSheet;
  readonly today: string;
}) {
  const { microcycles } = sheet;
  const [selectedIndex, setSelectedIndex] = useState(
    () => openingMicrocycle(microcycles, today)?.index
  );
  const [openPlayerIds, setOpenPlayerIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [teamOpen, setTeamOpen] = useState(false);
  const [metricsFolded, setMetricsFolded] = useState(false);
  const [evolutionOpen, setEvolutionOpen] = useState(false);

  const position = Math.max(
    0,
    microcycles.findIndex((microcycle) => microcycle.index === selectedIndex)
  );
  const selected = microcycles[position];
  if (!selected) {
    return null;
  }

  const togglePlayer = (id: string): void => {
    setOpenPlayerIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-border-secondary border-b px-3 py-2">
        <div className="flex items-center gap-1">
          <Button
            aria-label="Microciclo anterior"
            disabled={position === 0}
            onClick={() => setSelectedIndex(microcycles[position - 1]?.index)}
            size="icon-sm"
            variant="outline"
          >
            <CaretLeftIcon weight="bold" />
          </Button>
          <p
            aria-live="polite"
            className="flex min-w-32 flex-col items-center leading-tight"
          >
            <span className="font-semibold text-sm text-text-primary">
              Microciclo {selected.index}
            </span>
            <span className="text-text-secondary text-xs tabular-nums">
              {selected.days[0]?.dateLabel} – {selected.days.at(-1)?.dateLabel}
            </span>
          </p>
          <Button
            aria-label="Microciclo siguiente"
            disabled={position === microcycles.length - 1}
            onClick={() => setSelectedIndex(microcycles[position + 1]?.index)}
            size="icon-sm"
            variant="outline"
          >
            <CaretRightIcon weight="bold" />
          </Button>
        </div>
        <Dialog onOpenChange={setEvolutionOpen} open={evolutionOpen}>
          <DialogTrigger render={<Button size="sm" variant="outline" />}>
            Evolución
          </DialogTrigger>
          <DialogContent
            className="grid-cols-[minmax(0,1fr)] gap-3 p-4 sm:max-w-3xl"
            showCloseButton={false}
          >
            <DialogTitle>Evolución</DialogTitle>
            <MicrocycleChart
              microcycles={microcycles}
              onSelect={setSelectedIndex}
              selected={selected}
              today={today}
            />
            <DialogClose render={<Button variant="outline" />}>
              Volver a la tabla
            </DialogClose>
          </DialogContent>
        </Dialog>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            aria-expanded={!metricsFolded}
            onClick={() => setMetricsFolded((folded) => !folded)}
            size="sm"
            variant="outline"
          >
            {metricsFolded ? "Desplegar métricas" : "Plegar métricas"}
          </Button>
          <Button
            onClick={() =>
              downloadCsvFile(
                buildCargaCsvFilename(sheet),
                formatCargaMicrocycleCsv(sheet)
              )
            }
            size="sm"
            variant="outline"
          >
            <DownloadSimpleIcon weight="fill" />
            Exportar
          </Button>
        </div>
      </div>
      {sheet.players.length === 0 ? (
        <p className="px-6 py-4 text-sm text-text-secondary">
          Añade jugadores al equipo para ver la carga del microciclo.
        </p>
      ) : (
        <ComparisonTable
          comparison={compareMicrocycle({
            sheet,
            microcycle: selected,
            today,
          })}
          days={selected.days}
          metricsFolded={metricsFolded}
          onTogglePlayer={togglePlayer}
          onToggleTeam={() => setTeamOpen((open) => !open)}
          openPlayerIds={openPlayerIds}
          teamOpen={teamOpen}
        />
      )}
    </div>
  );
}
