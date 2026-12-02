"use client";

import { type ReactNode, type RefObject, useEffect } from "react";

/** Scrolls the sheet sideways so a day column is centred or first in view. */
export function scrollSheetToDay(
  root: HTMLElement,
  day: string,
  align: "center" | "start"
): void {
  const target = root.querySelector(`[data-carga-day="${day}"]`);
  if (!(target instanceof HTMLElement)) {
    return;
  }
  const sticky = root.querySelector("[data-carga-name]");
  const stickyWidth =
    sticky instanceof HTMLElement ? sticky.getBoundingClientRect().width : 0;
  const rootRect = root.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const visibleStart = rootRect.left + stickyWidth;
  const visibleWidth = root.clientWidth - stickyWidth;
  root.scrollLeft +=
    align === "start"
      ? targetRect.left - visibleStart
      : targetRect.left +
        targetRect.width / 2 -
        (visibleStart + visibleWidth / 2);
}

export function CargaSheetScroll({
  anchorDay,
  children,
  ref,
}: {
  readonly anchorDay: string | null;
  readonly children: ReactNode;
  readonly ref: RefObject<HTMLDivElement | null>;
}) {
  useEffect(() => {
    if (ref.current && anchorDay) {
      scrollSheetToDay(ref.current, anchorDay, "center");
    }
  }, [anchorDay, ref]);

  return (
    <div className="min-h-0 flex-1 overflow-auto" ref={ref}>
      {children}
    </div>
  );
}
