"use client";

import { useState } from "react";

type LocalSave = {
  readonly replaced: number | null;
  readonly value: number | null;
};

/**
 * Server values with this screen's saves on top. A save stops applying as soon
 * as the server sends something other than the value it replaced.
 */
export function useSavedValues(server: ReadonlyMap<string, number>) {
  const [saves, setSaves] = useState<ReadonlyMap<string, LocalSave>>(new Map());

  const savedValueOf = (key: string): number | null => {
    const fromServer = server.get(key) ?? null;
    const save = saves.get(key);
    return save && save.replaced === fromServer ? save.value : fromServer;
  };

  const markSaved = (key: string, value: number | null): void => {
    const replaced = server.get(key) ?? null;
    setSaves((current) => new Map(current).set(key, { replaced, value }));
  };

  return [savedValueOf, markSaved] as const;
}
