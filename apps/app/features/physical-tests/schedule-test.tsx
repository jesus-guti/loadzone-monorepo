"use client";

import { CalendarPlusIcon, CheckIcon } from "@phosphor-icons/react";
import {
  PHYSICAL_TESTS,
  type PhysicalTestKind,
} from "@repo/database/physical-tests";
import { Button, buttonVariants } from "@repo/design-system/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/design-system/components/dialog";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { sessionOpenHref } from "@/lib/session-href";
import { formatTestDay } from "./format-test-day";
import type { UpcomingSession } from "./queries";
import { newSessionHref } from "./url";
import { usePlannedTest } from "./use-planned-test";

const weekdayFormat = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  timeZone: "UTC",
});

function sessionDay(date: string, today: string): string {
  return date === today
    ? "Hoy"
    : `${weekdayFormat.format(new Date(`${date}T00:00:00.000Z`))} ${formatTestDay(date, today)}`;
}

function SessionOption({
  kind,
  session,
  today,
}: {
  readonly kind: PhysicalTestKind;
  readonly session: UpcomingSession;
  readonly today: string;
}): React.JSX.Element {
  const [planned, toggle] = usePlannedTest({
    sessionId: session.id,
    kind,
    planned: session.tests.includes(kind),
  });
  return (
    <button
      aria-pressed={planned}
      className="flex min-h-14 w-full items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
      onClick={toggle}
      type="button"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-sm border",
          planned
            ? "border-transparent bg-text-primary text-bg-primary"
            : "border-border-secondary"
        )}
      >
        {planned ? <CheckIcon className="size-3.5" weight="bold" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium text-sm text-text-primary">
          {session.title}
        </span>
        <span className="block text-text-secondary text-xs tabular-nums">
          {sessionDay(session.date, today)} · {session.time}
        </span>
      </span>
    </button>
  );
}

export function ScheduleTest({
  kind,
  sessions,
  today,
}: {
  readonly kind: PhysicalTestKind;
  readonly sessions: readonly UpcomingSession[];
  readonly today: string;
}): React.JSX.Element {
  const { label } = PHYSICAL_TESTS[kind];
  const next = sessions.find((session) => session.tests.includes(kind));

  return (
    <Dialog>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <DialogTrigger
          render={
            <Button className="h-11" type="button" variant="outline">
              <CalendarPlusIcon aria-hidden className="size-4" />
              Programar
            </Button>
          }
        />
        {next ? (
          <Link
            className="text-text-secondary text-xs underline underline-offset-4 hover:text-text-primary"
            href={sessionOpenHref(next.id)}
          >
            Próximo: {sessionDay(next.date, today)}
          </Link>
        ) : null}
      </div>
      <DialogContent className="pb-4">
        <DialogHeader className="pb-0">
          <DialogTitle>Programar {label}</DialogTitle>
          <DialogDescription>
            {sessions.length > 0
              ? "Marca las sesiones en las que se hará."
              : "No hay entrenamientos próximos. Crea uno y el test quedará apuntado."}
          </DialogDescription>
        </DialogHeader>
        {sessions.length > 0 ? (
          <ul className="max-h-[50dvh] divide-y divide-border-secondary overflow-y-auto px-4">
            {sessions.map((session) => (
              <li key={session.id}>
                <SessionOption kind={kind} session={session} today={today} />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="px-4">
          <Link
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-11 w-full"
            )}
            href={newSessionHref(kind)}
          >
            Nueva sesión con {label}
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
