"use client";

import { CaretUpIcon, XIcon } from "@phosphor-icons/react/ssr";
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

/**
 * The calendar and, whenever the URL names one, the session sheet: below the
 * selected week, or to the right of the whole calendar when there is room.
 */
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
    <div className="@container/sessions flex flex-1 flex-col">
      <div className="flex flex-1 @6xl/sessions:flex-row flex-col">
        <div
          className={
            open
              ? "relative @6xl/sessions:flex-1 @6xl/sessions:px-0 px-1 md:px-6"
              : "flex-1 p-4 md:p-6"
          }
        >
          <div
            className={cn(
              open
                ? "@6xl/sessions:absolute @6xl/sessions:inset-0 @6xl/sessions:overflow-y-auto @6xl/sessions:p-6"
                : null
            )}
          >
            <SessionCalendar
              collapsed={open}
              selectedDay={day}
              selectedSessionId={openSessionId(pathname)}
              sessions={sessions}
            />
          </div>
        </div>
        {open ? (
          // The content is absolute so the sheet scrolls inside, and on a short
          // screen its minimum height makes the page scroll instead.
          <section
            aria-label="Sesión"
            className="slide-in-from-bottom-16 @6xl/sessions:slide-in-from-bottom-0 @6xl/sessions:slide-in-from-right-16 relative @6xl/sessions:mt-0 mt-2 min-h-96 @6xl/sessions:w-[30rem] @6xl/sessions:flex-none flex-1 animate-in motion-reduce:animate-none print:min-h-0"
          >
            <div className="@container absolute inset-0 flex flex-col overflow-hidden @6xl/sessions:rounded-t-none rounded-t-xl @6xl/sessions:rounded-tl-xl border border-border-secondary border-b-0 bg-bg-primary shadow-lg print:static print:overflow-visible">
              <div className="flex shrink-0 items-center justify-between gap-2 border-border-secondary border-b py-1 pr-2 @2xl:pl-6 pl-4">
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
                  <CaretUpIcon className="@6xl/sessions:hidden size-5" />
                  <XIcon className="@6xl/sessions:block hidden size-5" />
                </Link>
              </div>
              <div
                className="min-h-0 flex-1 overflow-y-auto print:overflow-visible"
                key={pathname}
              >
                <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col @2xl:px-6 px-4">
                  {children}
                </div>
              </div>
            </div>
          </section>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
