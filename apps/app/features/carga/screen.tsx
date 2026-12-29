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
import styles from "./comparison.module.css";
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
            className={styles.toolbarButton}
            disabled={position === 0}
            onClick={() => setSelectedIndex(microcycles[position - 1]?.index)}
            size="icon-sm"
            variant="outline"
          >
            <span aria-hidden className={styles.icon}>
              <CaretLeftIcon weight="bold" />
              <CaretLeftIcon weight="fill" />
            </span>
          </Button>
          <p
            aria-live="polite"
            className="flex min-w-32 flex-col items-center text-center leading-tight"
          >
            <span className={styles.appear} key={selected.index}>
              <span className="block font-semibold text-sm text-text-primary">
                Microciclo {selected.index}
              </span>
              <span className="block text-text-secondary text-xs tabular-nums">
                {selected.days[0]?.dateLabel} –{" "}
                {selected.days.at(-1)?.dateLabel}
              </span>
            </span>
          </p>
          <Button
            aria-label="Microciclo siguiente"
            className={styles.toolbarButton}
            disabled={position === microcycles.length - 1}
            onClick={() => setSelectedIndex(microcycles[position + 1]?.index)}
            size="icon-sm"
            variant="outline"
          >
            <span aria-hidden className={styles.icon}>
              <CaretRightIcon weight="bold" />
              <CaretRightIcon weight="fill" />
            </span>
          </Button>
        </div>
        <Dialog onOpenChange={setEvolutionOpen} open={evolutionOpen}>
          <DialogTrigger
            render={
              <Button
                className={styles.toolbarButton}
                size="sm"
                variant="outline"
              />
            }
          >
            Evolución
          </DialogTrigger>
          <DialogContent
            className="grid-cols-[minmax(0,1fr)] gap-3 p-4 motion-reduce:animate-none! sm:max-w-3xl"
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
            className={styles.toolbarButton}
            onClick={() => setMetricsFolded((folded) => !folded)}
            size="sm"
            variant="outline"
          >
            <span className={styles.appear} key={String(metricsFolded)}>
              {metricsFolded ? "Desplegar métricas" : "Plegar métricas"}
            </span>
          </Button>
          <Button
            className={styles.toolbarButton}
            onClick={() =>
              downloadCsvFile(
                buildCargaCsvFilename(sheet),
                formatCargaMicrocycleCsv(sheet)
              )
            }
            size="sm"
            variant="outline"
          >
            <span aria-hidden className={styles.icon}>
              <DownloadSimpleIcon />
              <DownloadSimpleIcon weight="fill" />
            </span>
            Exportar
          </Button>
        </div>
      </div>
      {sheet.players.length === 0 ? (
        <p className="px-6 py-4 text-sm text-text-secondary">Sin jugadores</p>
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
