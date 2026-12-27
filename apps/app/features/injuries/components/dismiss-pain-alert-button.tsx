"use client";

import { Button } from "@repo/design-system/components/button";
import { toast } from "@repo/design-system/components/sonner";
import { useTransition } from "react";
import {
  dismissPainAlert,
  type InjuryActionResult,
  restorePainAlert,
} from "../actions/injury-actions";

type DismissPainAlertButtonProperties = {
  readonly painAlertId: string;
};

export function DismissPainAlertButton({
  painAlertId,
}: DismissPainAlertButtonProperties): React.JSX.Element {
  const [pending, startTransition] = useTransition();

  const handleDismiss = (): void => {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("painAlertId", painAlertId);
      const result = await dismissPainAlert({ success: false }, formData).catch(
        (): InjuryActionResult => ({ success: false })
      );
      if (!result.success) {
        toast.error(result.error ?? "No se pudo descartar el aviso.");
        return;
      }
      toast.success("Aviso descartado", {
        action: {
          label: "Deshacer",
          onClick: async () => {
            const restored = await restorePainAlert(
              { success: false },
              formData
            ).catch((): InjuryActionResult => ({ success: false }));
            if (!restored.success) {
              toast.error(restored.error ?? "No se pudo deshacer.");
            }
          },
        },
      });
    });
  };

  return (
    <Button
      disabled={pending}
      onClick={handleDismiss}
      size="sm"
      type="button"
      variant="ghost"
    >
      {pending ? "Descartando…" : "Descartar"}
    </Button>
  );
}
