"use client";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import { useIsHydrated } from "@repo/design-system/hooks/use-mobile";
import { cn } from "@repo/design-system/lib/utils";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import { nameInitials } from "@/lib/name-initials";
import { kickoffLabel } from "./changes-window";
import { FORMATION_LABEL, type Formation } from "./derive";
import { formationLines, type Slots } from "./lineup";
import { Pitch, type PlayerChip } from "./pitch";

export type MatchHeading = {
  readonly club: string;
  readonly team: string;
  readonly crestUrl: string | null;
  readonly title: string;
  readonly location: string | null;
};

type LineupReportProps = {
  readonly heading: MatchHeading;
  readonly startsAt: string;
  readonly timeZone: string;
  readonly formation: Formation;
  readonly slots: Slots;
  readonly bench: readonly string[];
  readonly chip: (playerId: string) => PlayerChip;
  readonly fullNameOf: (playerId: string) => string;
};

const MATCH_DATE: Intl.DateTimeFormatOptions = {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
};

const SPACIOUS_BENCH_LIMIT = 12;

const SECTION_TITLE_CLASS =
  "flex items-baseline justify-between border-text-primary border-b pb-[1.5mm] font-bold text-[10pt] uppercase tracking-[0.14em]";

export function LineupReport(props: LineupReportProps): ReactElement | null {
  const hydrated = useIsHydrated();
  const empty =
    props.bench.length === 0 && props.slots.every((id) => id === null);
  if (!hydrated || empty) {
    return null;
  }
  const { heading } = props;
  const spaciousBench = props.bench.length <= SPACIOUS_BENCH_LIMIT;
  const date = kickoffLabel(
    new Date(props.startsAt),
    props.timeZone,
    MATCH_DATE
  );

  return createPortal(
    <article aria-label="Informe de alineación" className="lineup-report">
      <div className="flex flex-col gap-[6mm] px-[15mm] pt-[12mm]">
        <header className="flex items-center gap-[6mm] border-text-primary border-b-2 pb-[5mm]">
          <Avatar className="size-[20mm] rounded-none after:hidden">
            {heading.crestUrl ? (
              <AvatarImage
                alt={`Escudo de ${heading.club}`}
                className="rounded-none object-contain"
                src={heading.crestUrl}
              />
            ) : null}
            <AvatarFallback className="rounded-none border border-border-primary bg-bg-primary font-bold text-[18pt] text-text-primary">
              {nameInitials(heading.club)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col gap-[1mm]">
            <p className="truncate font-semibold text-[9pt] text-text-secondary uppercase tracking-[0.16em]">
              {heading.club} · {heading.team}
            </p>
            <h1 className="line-clamp-2 break-words font-bold text-[22pt] leading-tight tracking-tight">
              {heading.title}
            </h1>
            <p className="line-clamp-2 break-words text-[11pt] text-text-secondary">
              {[date, heading.location].filter(Boolean).join(" · ")}
            </p>
          </div>
        </header>

        <div className="flex gap-[8mm]">
          <div className="w-5/9 shrink-0">
            <Pitch
              chip={(id) => ({ ...props.chip(id), detail: "" })}
              formation={props.formation}
              selectedId={null}
              slots={props.slots}
            />
          </div>
          <section className="flex min-w-0 flex-1 flex-col">
            <h2 className={SECTION_TITLE_CLASS}>
              Once titular
              <span className="tabular-nums">
                {FORMATION_LABEL[props.formation]}
              </span>
            </h2>
            <ol className="flex flex-1 flex-col divide-y divide-border-secondary">
              {formationLines(props.formation)
                .flat()
                .map((post) => {
                  const id = props.slots[post];
                  return (
                    <li
                      className="flex flex-1 items-center text-[12pt] leading-tight"
                      key={post}
                    >
                      <span className="line-clamp-2 break-words">
                        {id ? props.fullNameOf(id) : null}
                      </span>
                    </li>
                  );
                })}
            </ol>
          </section>
        </div>

        {props.bench.length > 0 ? (
          <section className="flex flex-col">
            <h2 className={SECTION_TITLE_CLASS}>Banquillo</h2>
            <ul className="grid grid-cols-3 gap-x-[6mm]">
              {props.bench.map((id) => (
                <li
                  className={cn(
                    "border-border-secondary border-b text-[10pt] leading-tight",
                    spaciousBench ? "py-[2mm]" : "py-[1mm]"
                  )}
                  key={id}
                >
                  <span
                    className={
                      spaciousBench
                        ? "line-clamp-2 break-words"
                        : "block truncate"
                    }
                  >
                    {props.fullNameOf(id)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>,
    document.body
  );
}
