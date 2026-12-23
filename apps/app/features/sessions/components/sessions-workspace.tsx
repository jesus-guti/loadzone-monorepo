"use client";

import { CaretUpIcon } from "@phosphor-icons/react/ssr";
import { buttonVariants } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { openSessionId, selectedDay } from "../selected-day";
import { type CalendarSession, SessionCalendar } from "./session-calendar";

const DAY_LABEL = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** The calendar, and over it the session sheet whenever the URL names one. */
export function SessionsWorkspace({
  sessions,
  children,
}: {
  readonly sessions: readonly CalendarSession[];
  readonly children: ReactNode;
}): ReactElement {
  const pathname = usePathname();
  const date = useSearchParams().get("date");
  const open = pathname !== "/sessions";
  const day = selectedDay({ pathname, date, sessions });

  return (
    <div className="flex flex-1 flex-col">
      <div className={open ? "px-1 md:px-6" : "flex-1 p-4 md:p-6"}>
        <SessionCalendar
          collapsed={open}
          selectedDay={day}
          selectedSessionId={openSessionId(pathname)}
          sessions={sessions}
        />
      </div>
      {open ? (
        // The content is absolute so the sheet scrolls inside, and on a short
        // screen its minimum height makes the page scroll instead.
        <section
          aria-label="Sesión"
          className="slide-in-from-bottom-16 relative mt-2 min-h-96 flex-1 animate-in motion-reduce:animate-none print:min-h-0"
        >
          <div className="absolute inset-0 flex flex-col overflow-hidden rounded-t-xl border border-border-secondary border-b-0 bg-bg-primary shadow-lg print:static print:overflow-visible">
            <div className="flex shrink-0 items-center justify-between gap-2 border-border-secondary border-b py-1 pr-2 pl-4 md:pl-6">
              <p className="font-medium text-sm text-text-primary">
                {day ? DAY_LABEL.format(day) : null}
              </p>
              <Link
                aria-label="Volver al calendario"
                className={cn(
                  buttonVariants({ size: "icon", variant: "ghost" }),
                  "size-11"
                )}
                href="/sessions"
              >
                <CaretUpIcon className="size-5" />
              </Link>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto print:overflow-visible"
              key={pathname}
            >
              <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col px-4 md:px-6">
                {children}
              </div>
            </div>
          </div>
        </section>
      ) : (
        children
      )}
    </div>
  );
}
