"use client";

import type { PhysicalTestKind } from "@repo/database/physical-tests";
import { toast } from "@repo/design-system/components/sonner";
import { useOptimistic, useTransition } from "react";
import { setSessionTest } from "./actions";

/** Whether a Session plans a test, and a toggle that saves in a single tap. */
export function usePlannedTest({
  sessionId,
  kind,
  planned,
}: {
  readonly sessionId: string;
  readonly kind: PhysicalTestKind;
  readonly planned: boolean;
}): readonly [boolean, () => void] {
  const [shown, setShown] = useOptimistic(planned);
  const [, startTransition] = useTransition();

  const toggle = (): void => {
    const next = !shown;
    startTransition(async () => {
      setShown(next);
      try {
        const result = await setSessionTest({ sessionId, kind, planned: next });
        if (!result.success) {
          toast.error(result.error);
        }
      } catch {
        toast.error("No se pudo guardar. Revisa la conexión.");
      }
    });
  };

  return [shown, toggle];
}
