"use client";

import { toast } from "@repo/design-system/components/sonner";
import { useActionState, useEffect, useEffectEvent } from "react";
import type { InjuryActionResult } from "../actions/injury-actions";

type Submission = { result: InjuryActionResult };

export function useInjuryFormAction(
  action: (
    previous: InjuryActionResult,
    data: FormData
  ) => Promise<InjuryActionResult>,
  onSuccess: () => void
) {
  const [submission, formAction, pending] = useActionState(
    async (
      previous: Submission | null,
      data: FormData
    ): Promise<Submission> => {
      try {
        const result = await action(
          previous?.result ?? { success: false },
          data
        );
        return { result };
      } catch {
        return {
          result: {
            success: false,
            error: "No se pudo guardar la lesión. Vuelve a intentarlo.",
          },
        };
      }
    },
    null
  );

  const report = useEffectEvent((result: InjuryActionResult) => {
    if (result.success) {
      onSuccess();
    } else {
      toast.error(result.error ?? "No se pudo guardar la lesión.");
    }
  });

  useEffect(() => {
    if (submission) {
      report(submission.result);
    }
  }, [submission]);

  return { formAction, pending };
}
