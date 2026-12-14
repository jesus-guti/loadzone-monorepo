/**
 * QUARANTINED (no-new-usage) — decorative Aceternity-style export.
 * Do not add new product call sites. Prefer regenerable primitives (`components/ui`)
 * and semantic tokens, or keep decoration app-local under the consuming app.
 * Kept in place for import stability; see ADR 0001 and `.scratch/jes-40-quarantine-ds/map.md`.
 */
"use client";
import { cn } from "@repo/design-system/lib/utils";

import { motion } from "motion/react";
import type React from "react";
import { useCallback, useEffect, useState } from "react";

type Direction = "TOP" | "LEFT" | "BOTTOM" | "RIGHT";

type HoverBorderGradientOwnProps<T extends React.ElementType> = {
  as?: T;
  containerClassName?: string;
  className?: string;
  duration?: number;
  clockwise?: boolean;
  beamColor?: string;
  glowColor?: string;
  surfaceClassName?: string;
};

type HoverBorderGradientProps<T extends React.ElementType> =
  React.PropsWithChildren<HoverBorderGradientOwnProps<T>> &
    Omit<
      React.ComponentPropsWithoutRef<T>,
      keyof HoverBorderGradientOwnProps<T> | "children" | "className"
    >;

/**
 * @deprecated Quarantined decorative export — no-new-usage. Prefer primitives/tokens or app-local décor.
 */
export function HoverBorderGradient<T extends React.ElementType = "button">({
  children,
  containerClassName,
  className,
  as,
  duration = 1,
  clockwise = true,
  beamColor = "rgba(255, 255, 255, 0.95)",
  glowColor = "#3275F8",
  surfaceClassName,
  ...props
}: HoverBorderGradientProps<T>) {
  const Tag = as ?? "button";
  const [hovered, setHovered] = useState<boolean>(false);
  const [direction, setDirection] = useState<Direction>("TOP");

  const rotateDirection = useCallback(
    (currentDirection: Direction): Direction => {
      const directions: Direction[] = ["TOP", "LEFT", "BOTTOM", "RIGHT"];
      const currentIndex = directions.indexOf(currentDirection);
      const nextIndex = clockwise
        ? (currentIndex - 1 + directions.length) % directions.length
        : (currentIndex + 1) % directions.length;
      return directions[nextIndex];
    },
    [clockwise]
  );

  const movingMap: Record<Direction, string> = {
    TOP: `radial-gradient(20.7% 50% at 50% 0%, ${beamColor} 0%, rgba(255, 255, 255, 0) 100%)`,
    LEFT: `radial-gradient(16.6% 43.1% at 0% 50%, ${beamColor} 0%, rgba(255, 255, 255, 0) 100%)`,
    BOTTOM: `radial-gradient(20.7% 50% at 50% 100%, ${beamColor} 0%, rgba(255, 255, 255, 0) 100%)`,
    RIGHT: `radial-gradient(16.2% 41.199999999999996% at 100% 50%, ${beamColor} 0%, rgba(255, 255, 255, 0) 100%)`,
  };

  const highlight = `radial-gradient(75% 181.15942028985506% at 50% 50%, ${glowColor} 0%, rgba(255, 255, 255, 0) 100%)`;

  useEffect(() => {
    if (!hovered) {
      const interval = setInterval(() => {
        setDirection((prevState) => rotateDirection(prevState));
      }, duration * 1000);
      return () => clearInterval(interval);
    }
  }, [hovered, duration, rotateDirection]);
  return (
    <Tag
      className={cn(
        "relative flex h-min w-fit flex-col items-center justify-center overflow-visible rounded-full border bg-black/20 box-decoration-clone p-px transition duration-500 hover:bg-black/10 dark:bg-white/20",
        containerClassName
      )}
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
      {...(props as Omit<
        React.ComponentPropsWithoutRef<T>,
        keyof HoverBorderGradientOwnProps<T> | "children" | "className"
      >)}
    >
      <div
        className={cn(
          "z-10 w-auto rounded-[inherit] bg-black px-4 py-2 text-white",
          className
        )}
      >
        {children}
      </div>
      <motion.div
        animate={{
          background: hovered
            ? [movingMap[direction], highlight]
            : movingMap[direction],
        }}
        className={cn(
          "absolute inset-0 z-0 flex-none overflow-hidden rounded-[inherit]"
        )}
        initial={{ background: movingMap[direction] }}
        style={{
          filter: "blur(2px)",
          position: "absolute",
          width: "100%",
          height: "100%",
        }}
        transition={{ ease: "linear", duration: duration ?? 1 }}
      />
      <div
        className={cn(
          "absolute inset-[2px] z-1 flex-none rounded-[100px] bg-black",
          surfaceClassName
        )}
      />
    </Tag>
  );
}
