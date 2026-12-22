"use client";

import { toast } from "@repo/design-system/components/sonner";
import { useCallback, useLayoutEffect, useRef } from "react";

export type SettingsFieldResult = {
  success: boolean;
  error?: string;
};

const TEXT_DEBOUNCE_MS = 300;

type SaveSettingsField = () => Promise<SettingsFieldResult>;

type PendingSave = {
  timer: ReturnType<typeof setTimeout>;
  save: SaveSettingsField;
};

type UseSettingsAutosaveOptions = {
  readonly teamId: string;
  readonly routeKey: string;
};

/**
 * Field-level autosave helper: generation counter ignores stale completions
 * when team or route context changes (JES-58).
 */
export function useSettingsAutosave({
  teamId,
  routeKey,
}: UseSettingsAutosaveOptions) {
  const generationRef = useRef(0);
  const pendingSaves = useRef(new Map<string, PendingSave>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: changing team or route invalidates this generation of saves
  useLayoutEffect(() => {
    const pending = pendingSaves.current;
    return () => {
      generationRef.current += 1;
      for (const { timer } of pending.values()) {
        clearTimeout(timer);
      }
      pending.clear();
    };
  }, [teamId, routeKey]);

  const runSave = useCallback(
    async (save: SaveSettingsField, generation: number): Promise<void> => {
      let result: SettingsFieldResult;
      try {
        result = await save();
      } catch {
        result = { success: false };
      }
      if (generation !== generationRef.current) {
        return;
      }
      if (!result.success) {
        toast.error(result.error ?? "No se pudo guardar el cambio.");
      }
    },
    []
  );

  const saveImmediate = useCallback(
    (save: SaveSettingsField): void => {
      const generation = generationRef.current;
      void runSave(save, generation);
    },
    [runSave]
  );

  const flushDebounced = useCallback(
    (fieldKey: string): void => {
      const pending = pendingSaves.current.get(fieldKey);
      if (!pending) {
        return;
      }
      clearTimeout(pending.timer);
      pendingSaves.current.delete(fieldKey);
      const generation = generationRef.current;
      void runSave(pending.save, generation);
    },
    [runSave]
  );

  const saveDebounced = useCallback(
    (fieldKey: string, save: SaveSettingsField): void => {
      const existing = pendingSaves.current.get(fieldKey);
      if (existing) {
        clearTimeout(existing.timer);
      }
      const timer = setTimeout(() => {
        flushDebounced(fieldKey);
      }, TEXT_DEBOUNCE_MS);
      pendingSaves.current.set(fieldKey, { timer, save });
    },
    [flushDebounced]
  );

  return { saveImmediate, saveDebounced, flushDebounced };
}
