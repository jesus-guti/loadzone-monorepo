"use client";

import {
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  CaretLeftIcon,
  CaretRightIcon,
  DotsSixIcon,
  DotsSixVerticalIcon,
  PlusIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";
import { toast } from "@repo/design-system/components/sonner";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { formatYmd, toWallClock } from "@/lib/wall-clock";
import { moveSession } from "../actions/session-actions";
import { sameTimeOnDay } from "../quick-session";

export type CalendarSession = {
  id: string;
  title: string;
  type: "TRAINING" | "MATCH" | "RECOVERY" | "OTHER";
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  /** Wall clock, see toWallClock. */
  startsAt: string;
  endsAt: string;
  href: string;
  /** Names of the planned Physical Tests, or null when there are none. */
  tests: string | null;
};

type ViewMode = "month" | "week";

type SessionCalendarProps = {
  readonly sessions: readonly CalendarSession[];
  /** Shows only the week of the cursor, unless the sheet fits beside the calendar. */
  readonly collapsed: boolean;
  readonly selectedDay: Date | null;
  readonly selectedSessionId: string | null;
};

const WEEKDAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];
const MONTH_LABELS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** Pastel fills (tinted surfaces, not solid brand/danger). */
const TYPE_EVENT_SURFACE: Record<CalendarSession["type"], string> = {
  TRAINING: "bg-brand/14 text-text-primary dark:bg-brand/20",
  MATCH: "bg-danger/12 text-text-primary dark:bg-danger/18",
  RECOVERY: "bg-success/13 text-text-primary dark:bg-success/18",
  OTHER: "bg-chart-3/14 text-text-primary dark:bg-chart-3/18",
};

const TYPE_LEGEND_SWATCH: Record<CalendarSession["type"], string> = {
  TRAINING: "bg-brand/55 dark:bg-brand/45",
  MATCH: "bg-danger/50 dark:bg-danger/45",
  RECOVERY: "bg-success/50 dark:bg-success/45",
  OTHER: "bg-chart-3/48 dark:bg-chart-3/42",
};

function formatSessionTime(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const TYPE_LABEL: Record<CalendarSession["type"], string> = {
  TRAINING: "Entreno",
  MATCH: "Partido",
  RECOVERY: "Recuperación",
  OTHER: "Otro",
};

function startOfDay(date: Date): Date {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getMondayBased(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function buildMonthGrid(reference: Date): Date[] {
  const first = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const offset = getMondayBased(first);
  const start = new Date(first);
  start.setDate(start.getDate() - offset);
  start.setHours(0, 0, 0, 0);

  return Array.from({ length: 42 }, (_, index) => {
    const value = new Date(start);
    value.setDate(start.getDate() + index);
    return value;
  });
}

function buildWeekGrid(reference: Date): Date[] {
  const offset = getMondayBased(reference);
  const start = new Date(reference);
  start.setDate(start.getDate() - offset);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const value = new Date(start);
    value.setDate(start.getDate() + index);
    return value;
  });
}

function buildHrefForNew(date: Date): string {
  return `/sessions/new?date=${formatYmd(date)}`;
}

function formatWeekRange(days: readonly Date[]): string {
  const firstDay = days[0];
  const lastDay = days.at(-1);
  if (!(firstDay && lastDay)) {
    return "";
  }
  if (firstDay.getMonth() === lastDay.getMonth()) {
    return `${firstDay.getDate()} - ${lastDay.getDate()} ${MONTH_LABELS[firstDay.getMonth()]} ${firstDay.getFullYear()}`;
  }
  return `${firstDay.getDate()} ${MONTH_LABELS[firstDay.getMonth()]} - ${lastDay.getDate()} ${MONTH_LABELS[lastDay.getMonth()]} ${firstDay.getFullYear()}`;
}

function getDayNumberTone(
  isCurrentMonth: boolean,
  isToday: boolean
): string | null {
  if (!isCurrentMonth) {
    return "text-text-tertiary";
  }
  return isToday ? null : "text-text-secondary";
}

function DayCell({
  ymd,
  selected,
  className,
  children,
}: {
  readonly selected: boolean;
  readonly ymd: string;
  readonly className: string;
  readonly children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: ymd });
  return (
    <div
      aria-current={selected ? "date" : "false"}
      className={cn(className, isOver ? "bg-brand/10" : null)}
      ref={setNodeRef}
    >
      {children}
    </div>
  );
}

type CalendarDrag = {
  readonly sessionId: string;
  readonly sourceYmd: string;
  readonly overYmd: string | null;
};

function minutesOfDay(iso: string): number {
  const date = new Date(iso);
  return date.getHours() * 60 + date.getMinutes();
}

function draggedPreview(
  drag: CalendarDrag | null,
  ymd: string,
  sessions: readonly CalendarSession[]
): CalendarSession | undefined {
  if (!drag || drag.overYmd !== ymd || drag.overYmd === drag.sourceYmd) {
    return;
  }
  return sessions.find((session) => session.id === drag.sessionId);
}

function visibleRows(
  events: readonly CalendarSession[],
  preview: CalendarSession | undefined
): ReadonlyArray<{
  readonly event: CalendarSession;
  readonly preview: boolean;
}> {
  const capped = events.slice(0, 3).map((event) => ({ event, preview: false }));
  if (!preview) {
    return capped;
  }
  const previewMinutes = minutesOfDay(preview.startsAt);
  const at = capped.findIndex(
    (row) => minutesOfDay(row.event.startsAt) > previewMinutes
  );
  const next = [...capped];
  next.splice(at < 0 ? next.length : at, 0, { event: preview, preview: true });
  return next;
}

function SessionChipLabel({ event }: { readonly event: CalendarSession }) {
  return (
    <>
      <span className="break-words font-medium text-[10px] leading-tight md:hidden">
        {TYPE_LABEL[event.type]}
      </span>
      <span className="hidden min-w-0 flex-1 basis-16 truncate font-medium text-[11px] leading-tight hover:underline md:block">
        {event.title}
      </span>
      <span className="shrink-0 text-[10px] text-text-secondary leading-tight md:ml-auto md:text-[11px]">
        {formatSessionTime(event.startsAt)}
      </span>
    </>
  );
}

function PlannedTests({ tests }: { readonly tests: string | null }) {
  return tests ? (
    <span className="break-words text-[10px] text-text-secondary leading-tight md:basis-full">
      Tests<span className="hidden md:inline">: {tests}</span>
    </span>
  ) : null;
}

function EventChip({
  event,
  dimmed,
  open,
}: {
  readonly open: boolean;
  readonly event: CalendarSession;
  readonly dimmed: boolean;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: event.id,
  });
  return (
    <div
      className={cn(
        TYPE_EVENT_SURFACE[event.type],
        "flex w-full min-w-0 flex-col rounded-sm md:flex-row md:items-stretch",
        event.status === "CANCELLED" && "line-through",
        open ? "ring-2 ring-brand ring-inset" : null,
        dimmed ? "opacity-40" : event.status === "CANCELLED" && "opacity-60"
      )}
      data-drag-source={dimmed ? "true" : "false"}
      ref={setNodeRef}
    >
      <button
        aria-label={`Arrastrar ${event.title} a otro día`}
        className="flex h-6 w-full shrink-0 cursor-grab touch-none items-center justify-center text-text-tertiary md:h-auto md:w-auto md:px-0.5"
        type="button"
        {...attributes}
        {...listeners}
      >
        <DotsSixIcon className="size-4 md:hidden" />
        <DotsSixVerticalIcon className="hidden size-4 md:block" />
      </button>
      <Link
        aria-current={open ? "page" : "false"}
        className="flex min-w-0 flex-1 flex-col gap-0.5 px-1 pb-1 text-left md:flex-row md:flex-wrap md:items-center md:gap-x-2 md:py-1 md:pr-2 md:pl-0"
        href={event.href}
      >
        <SessionChipLabel event={event} />
        <PlannedTests tests={event.tests} />
      </Link>
    </div>
  );
}

function SessionPreview({ event }: { readonly event: CalendarSession }) {
  return (
    <div
      aria-hidden
      className={cn(
        TYPE_EVENT_SURFACE[event.type],
        "pointer-events-none flex w-full min-w-0 flex-col rounded-sm opacity-80 md:flex-row md:items-stretch"
      )}
      data-drag-preview=""
    >
      <span className="flex h-6 w-full shrink-0 items-center justify-center text-text-tertiary md:h-auto md:w-auto md:px-0.5">
        <DotsSixIcon className="size-4 md:hidden" />
        <DotsSixVerticalIcon className="hidden size-4 md:block" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-1 pb-1 text-left md:flex-row md:flex-wrap md:items-center md:gap-x-2 md:py-1 md:pr-2 md:pl-0">
        <SessionChipLabel event={event} />
        <PlannedTests tests={event.tests} />
      </span>
    </div>
  );
}

function WeekdayLabels() {
  return (
    <div className="grid grid-cols-7 text-center font-medium text-text-tertiary text-xs">
      {WEEKDAY_LABELS.map((label) => (
        <div className="py-2" key={label}>
          {label}
        </div>
      ))}
    </div>
  );
}

function WeekStrip({
  days,
  sessionsByDay,
  selectedYmd,
  selectedSessionId,
}: {
  readonly days: readonly Date[];
  readonly sessionsByDay: ReadonlyMap<string, readonly CalendarSession[]>;
  readonly selectedYmd: string | null;
  readonly selectedSessionId: string | null;
}) {
  const todayYmd = formatYmd(new Date());
  return (
    <div>
      <WeekdayLabels />
      <ol aria-label="Semana" className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const key = formatYmd(day);
          const selected = key === selectedYmd;
          const events = sessionsByDay.get(key) ?? [];
          return (
            <li
              aria-current={selected ? "date" : "false"}
              className={cn(
                "flex min-w-0 flex-col gap-0.5 rounded-md p-0.5",
                selected ? "bg-brand/10 ring-1 ring-brand ring-inset" : null
              )}
              key={key}
            >
              <Link
                aria-label={`Crear sesión el ${key}`}
                className="flex min-h-9 items-center justify-center gap-0.5 font-medium text-text-secondary text-xs hover:text-brand"
                href={buildHrefForNew(day)}
              >
                <span
                  className={cn(
                    key === todayYmd ? "font-semibold text-brand" : null
                  )}
                >
                  {day.getDate()}
                </span>
                <PlusIcon className="size-3 text-text-tertiary" />
              </Link>
              {events.map((event) => {
                const open = event.id === selectedSessionId;
                return (
                  <Link
                    aria-current={open ? "page" : "false"}
                    className={cn(
                      TYPE_EVENT_SURFACE[event.type],
                      "flex min-h-9 min-w-0 flex-col items-center justify-center rounded-sm px-0.5 md:flex-row md:gap-1 md:px-1",
                      event.status === "CANCELLED"
                        ? "line-through opacity-60"
                        : null,
                      open ? "ring-2 ring-brand ring-inset" : null
                    )}
                    href={event.href}
                    key={event.id}
                  >
                    <SessionChipLabel event={event} />
                  </Link>
                );
              })}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function SessionCalendar({
  sessions,
  collapsed,
  selectedDay,
  selectedSessionId,
}: SessionCalendarProps) {
  const [view, setView] = useState<ViewMode>("month");
  const [cursor, setCursor] = useState<Date>(
    () => selectedDay ?? startOfDay(new Date())
  );
  const selectedYmd = selectedDay ? formatYmd(selectedDay) : null;
  const [followedYmd, setFollowedYmd] = useState(selectedYmd);
  // Follow the URL only when it points at another day, so browsing stays put.
  if (followedYmd !== selectedYmd) {
    setFollowedYmd(selectedYmd);
    if (selectedDay) {
      setCursor(selectedDay);
    }
  }

  const calendarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selectedYmd) {
      calendarRef.current
        ?.querySelector('[aria-current="date"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [selectedYmd]);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, CalendarSession[]>();
    for (const session of sessions) {
      const key = formatYmd(new Date(session.startsAt));
      const list = map.get(key) ?? [];
      list.push(session);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
      );
    }
    return map;
  }, [sessions]);

  const router = useRouter();
  const [, startTransition] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );
  const [drag, setDrag] = useState<CalendarDrag | null>(null);

  function handleDragStart(event: DragStartEvent): void {
    const source = sessions.find(
      (session) => session.id === String(event.active.id)
    );
    if (!source) {
      return;
    }
    setDrag({
      sessionId: source.id,
      sourceYmd: formatYmd(new Date(source.startsAt)),
      overYmd: null,
    });
  }

  function handleDragOver(event: DragOverEvent): void {
    const overYmd = event.over ? String(event.over.id) : null;
    setDrag((current) => (current ? { ...current, overYmd } : current));
  }

  function handleDragCancel(): void {
    setDrag(null);
  }

  function handleDragEnd(event: DragEndEvent): void {
    setDrag(null);
    const source = sessions.find(
      (session) => session.id === String(event.active.id)
    );
    const targetYmd = event.over ? String(event.over.id) : null;
    if (!(source && targetYmd)) {
      return;
    }
    const sourceStart = new Date(source.startsAt);
    if (targetYmd === formatYmd(sourceStart)) {
      return;
    }
    const [yearText, monthText, dayText] = targetYmd.split("-");
    const year = Number(yearText);
    const month = Number(monthText);
    const dayOfMonth = Number(dayText);
    if (!(year && month && dayOfMonth)) {
      return;
    }
    const startsAt = sameTimeOnDay(
      sourceStart,
      new Date(year, month - 1, dayOfMonth)
    );
    startTransition(async () => {
      const result = await moveSession({
        sessionId: source.id,
        startsAt: toWallClock(startsAt),
      });
      if (result.success) {
        toast.success("Sesión movida");
        router.refresh();
      } else {
        toast.error(result.error ?? "Error al mover la sesión.");
      }
    });
  }

  const days =
    view === "month" ? buildMonthGrid(cursor) : buildWeekGrid(cursor);
  const today = startOfDay(new Date());

  function goPrev(): void {
    const next = new Date(cursor);
    if (view === "month") {
      next.setMonth(next.getMonth() - 1);
    } else {
      next.setDate(next.getDate() - 7);
    }
    setCursor(next);
  }

  function goNext(): void {
    const next = new Date(cursor);
    if (view === "month") {
      next.setMonth(next.getMonth() + 1);
    } else {
      next.setDate(next.getDate() + 7);
    }
    setCursor(next);
  }

  function goToday(): void {
    setCursor(startOfDay(new Date()));
  }

  const headerLabel =
    view === "month"
      ? `${MONTH_LABELS[cursor.getMonth()]} ${cursor.getFullYear()}`
      : formatWeekRange(days);

  return (
    <>
      {collapsed ? (
        <div className="@6xl/sessions:hidden">
          <WeekStrip
            days={buildWeekGrid(cursor)}
            selectedSessionId={selectedSessionId}
            selectedYmd={selectedYmd}
            sessionsByDay={sessionsByDay}
          />
        </div>
      ) : null}
      <DndContext
        collisionDetection={pointerWithin}
        id="session-calendar"
        onDragCancel={handleDragCancel}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
        sensors={sensors}
      >
        <div
          className={cn(
            "max-md:-mx-4 bg-bg-primary max-md:w-[calc(100%+2rem)] max-md:rounded-none max-md:border-0",
            "md:rounded-lg md:border-0 md:border-border-tertiary",
            collapsed ? "@6xl/sessions:block hidden" : null
          )}
          ref={calendarRef}
        >
          <div className="flex flex-col gap-3 px-3 py-3 md:flex-row md:items-center md:justify-between md:px-4">
            <div className="flex items-center justify-between md:justify-start md:gap-1">
              <div className="flex items-center gap-1">
                <Button
                  aria-label="Anterior"
                  onClick={goPrev}
                  size="icon"
                  variant="ghost"
                >
                  <CaretLeftIcon className="size-4" />
                </Button>
                <Button
                  aria-label="Siguiente"
                  onClick={goNext}
                  size="icon"
                  variant="ghost"
                >
                  <CaretRightIcon className="size-4" />
                </Button>
                <Button
                  className="border-border-tertiary text-text-primary"
                  onClick={goToday}
                  size="sm"
                  variant="outline"
                >
                  Hoy
                </Button>
              </div>
              <p className="ml-3 font-semibold text-base text-text-primary tracking-tight md:ml-3">
                {headerLabel}
              </p>
            </div>
            <div className="flex justify-end">
              <div className="inline-flex items-center gap-1 rounded-md border border-border-tertiary bg-bg-primary p-0.5">
                <button
                  className={cn(
                    "rounded-sm px-3 py-1 font-medium text-xs transition-colors",
                    view === "month"
                      ? "bg-bg-secondary text-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  )}
                  onClick={() => setView("month")}
                  type="button"
                >
                  Mes
                </button>
                <button
                  className={cn(
                    "rounded-sm px-3 py-1 font-medium text-xs transition-colors",
                    view === "week"
                      ? "bg-bg-secondary text-text-primary"
                      : "text-text-secondary hover:text-text-primary"
                  )}
                  onClick={() => setView("week")}
                  type="button"
                >
                  Semana
                </button>
              </div>
            </div>
          </div>

          <WeekdayLabels />

          <div
            className={cn(
              "grid grid-cols-7",
              view === "month" ? "grid-rows-6" : "grid-rows-1"
            )}
          >
            {days.map((day, index) => {
              const key = formatYmd(day);
              const dayEvents = sessionsByDay.get(key) ?? [];
              const isCurrentMonth =
                view === "week" || day.getMonth() === cursor.getMonth();
              const isToday = isSameDay(day, today);
              const dayNumberTone = getDayNumberTone(isCurrentMonth, isToday);
              const previewEvent = draggedPreview(drag, key, sessions);
              const rows = visibleRows(dayEvents, previewEvent);

              return (
                <DayCell
                  className={cn(
                    "group relative flex min-h-[110px] flex-col px-1 py-1 md:min-h-[130px] md:border-border-tertiary/60 md:border-t md:border-l md:px-2 md:py-1.5",
                    index % 7 === 6 && "md:border-r",
                    index >= days.length - 7 && "md:border-b",
                    isCurrentMonth ? null : "bg-bg-secondary/40",
                    key === selectedYmd
                      ? "bg-brand/10 ring-1 ring-brand ring-inset"
                      : null
                  )}
                  key={key}
                  selected={key === selectedYmd}
                  ymd={key}
                >
                  <div
                    className="flex h-6 items-center justify-between"
                    data-day-header=""
                  >
                    <span
                      className={cn(
                        "inline-flex h-6 min-w-6 items-center justify-center font-medium text-xs",
                        dayNumberTone,
                        isToday
                          ? "glass-surface rounded-full bg-brand/15 px-1.5 font-semibold text-brand"
                          : null
                      )}
                      data-day-number=""
                    >
                      {day.getDate()}
                    </span>
                    <Link
                      aria-label={`Crear sesión el ${formatYmd(day)}`}
                      className="text-text-tertiary transition-opacity hover:text-brand md:opacity-0 md:group-hover:opacity-100"
                      href={buildHrefForNew(day)}
                    >
                      <PlusIcon className="size-4" />
                    </Link>
                  </div>

                  <div
                    className="mt-1 flex flex-1 flex-col gap-1"
                    data-day-events=""
                  >
                    {rows.map((row) =>
                      row.preview ? (
                        <SessionPreview
                          event={row.event}
                          key={`preview-${row.event.id}`}
                        />
                      ) : (
                        <EventChip
                          dimmed={drag?.sessionId === row.event.id}
                          event={row.event}
                          key={row.event.id}
                          open={row.event.id === selectedSessionId}
                        />
                      )
                    )}
                    {dayEvents.length > 3 ? (
                      <p className="px-0.5 text-[11px] text-text-tertiary md:px-1.5">
                        +{dayEvents.length - 3} más
                      </p>
                    ) : null}
                  </div>
                </DayCell>
              );
            })}
          </div>

          <div
            className={cn(
              "flex flex-wrap items-center gap-3 px-3 py-2 text-text-tertiary text-xs md:px-4",
              "max-md:border-0 md:border-border-tertiary md:border-t"
            )}
          >
            {(["TRAINING", "MATCH", "RECOVERY", "OTHER"] as const).map(
              (type) => (
                <span className="inline-flex items-center gap-2" key={type}>
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 shrink-0 rounded-[2px]",
                      TYPE_LEGEND_SWATCH[type]
                    )}
                  />
                  {TYPE_LABEL[type]}
                </span>
              )
            )}
          </div>
        </div>
      </DndContext>
    </>
  );
}
