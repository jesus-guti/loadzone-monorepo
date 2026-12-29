"use client";

import { useEffect } from "react";

type ScrollbarState = "hover" | "idle" | "scrolling";

const IDLE_DELAY_MS = 800;

const findScrollerUnderBar = ({ target, offsetX, offsetY }: PointerEvent) => {
  if (!(target instanceof HTMLElement)) {
    return null;
  }
  const onVerticalBar =
    target.scrollHeight > target.clientHeight && offsetX >= target.clientWidth;
  const onHorizontalBar =
    target.scrollWidth > target.clientWidth && offsetY >= target.clientHeight;
  return onVerticalBar || onHorizontalBar ? target : null;
};

export const ScrollbarActivity = () => {
  useEffect(() => {
    const controller = new AbortController();
    const listenerOptions = { passive: true, signal: controller.signal };
    const idleTimers = new Map<HTMLElement, number>();
    let hovered: HTMLElement | null = null;

    const setState = (scroller: HTMLElement, state: ScrollbarState) => {
      scroller.dataset.scrollbar = state;
    };

    const startIdleTimer = (scroller: HTMLElement) => {
      window.clearTimeout(idleTimers.get(scroller));
      const timer = window.setTimeout(() => {
        idleTimers.delete(scroller);
        if (scroller !== hovered) {
          setState(scroller, "idle");
        }
      }, IDLE_DELAY_MS);
      idleTimers.set(scroller, timer);
    };

    const setHovered = (scroller: HTMLElement | null) => {
      if (scroller === hovered) {
        return;
      }
      if (hovered) {
        setState(hovered, "scrolling");
        startIdleTimer(hovered);
      }
      hovered = scroller;
      if (hovered) {
        setState(hovered, "hover");
      }
    };

    document.addEventListener(
      "scroll",
      ({ target }) => {
        const scroller =
          target === document ? document.documentElement : target;
        if (!(scroller instanceof HTMLElement)) {
          return;
        }
        if (scroller !== hovered) {
          setState(scroller, "scrolling");
        }
        startIdleTimer(scroller);
      },
      { ...listenerOptions, capture: true }
    );
    document.addEventListener(
      "pointermove",
      (event) => setHovered(findScrollerUnderBar(event)),
      listenerOptions
    );
    document.documentElement.addEventListener(
      "pointerleave",
      () => setHovered(null),
      listenerOptions
    );

    return () => controller.abort();
  }, []);

  return null;
};
