"use client";

import { useState } from "react";

type LocalSave = {
  readonly replaced: readonly number[];
  readonly attempts: readonly number[];
};

const NO_ATTEMPTS: readonly number[] = [];

export function sameAttempts(
  left: readonly number[],
  right: readonly number[]
): boolean {
  return (
    left.length === right.length &&
    left.every((attempt, index) => attempt === right[index])
  );
}

/**
 * Server attempts with this screen's saves on top. A save stops applying as
 * soon as the server sends something other than the attempts it replaced.
 */
export function useSavedAttempts(
  server: ReadonlyMap<string, readonly number[]>
) {
  const [saves, setSaves] = useState<ReadonlyMap<string, LocalSave>>(new Map());

  const savedAttemptsOf = (key: string): readonly number[] => {
    const fromServer = server.get(key) ?? NO_ATTEMPTS;
    const save = saves.get(key);
    return save && sameAttempts(save.replaced, fromServer)
      ? save.attempts
      : fromServer;
  };

  const markSaved = (key: string, attempts: readonly number[]): void => {
    const replaced = server.get(key) ?? NO_ATTEMPTS;
    setSaves((current) => new Map(current).set(key, { replaced, attempts }));
  };

  return [savedAttemptsOf, markSaved] as const;
}
