"use client";

import dynamic from "next/dynamic";
import type { ReactElement } from "react";
import { useSyncExternalStore } from "react";

/** Matches the `lg:` breakpoint where the side panel becomes visible. */
const WIDE_QUERY = "(min-width: 1024px)";

/**
 * The real cromo, sheet and injury figure are client components with their own
 * CSS. They load after hydration, and only when the panel is visible, so the
 * sign-in form's first paint and mobile visits never pay for them.
 */
const SceneContent = dynamic(
  () => import("./sign-in-scene-content").then((mod) => mod.SignInSceneContent),
  { ssr: false }
);

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function SignInScene(): ReactElement | null {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false
  );

  return wide ? <SceneContent /> : null;
}
