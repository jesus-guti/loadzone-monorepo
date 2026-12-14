"use client";

import { Button } from "@repo/design-system/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/design-system/components/dialog";
import { Label } from "@repo/design-system/components/label";
import { toast } from "@repo/design-system/components/sonner";
import { useActionState, useEffect, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import {
  closeInjury,
  type InjuryActionResult,
} from "../actions/injury-actions";
import type { InjuryListItem } from "../types";

type CloseInjuryDialogProperties = {
  readonly injury: InjuryListItem | null;
  readonly todayCivil: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
};

const emptyResult: InjuryActionResult = { success: false };

export function CloseInjuryDialog({
  injury,
  todayCivil,
  open,
  onOpenChange,
}: CloseInjuryDialogProperties) {
  const [endDate, setEndDate] = useState(todayCivil);
  const [state, formAction, pending] = useActionState(closeInjury, emptyResult);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the end date when the dialog opens for a different injury
  useEffect(() => {
    if (open) {
      setEndDate(todayCivil);
    }
  }, [open, todayCivil, injury?.id]);

  useEffect(() => {
    if (state.success) {
      toast.success("Lesión dada de alta");
      onOpenChange(false);
    }
    if (state.error) {
      toast.error(state.error);
    }
  }, [state, onOpenChange]);

  if (!injury) {
    return null;
  }

  const labels = injury.regionLabels.join(", ");

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="bg-bg-primary text-text-primary sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Dar de alta</DialogTitle>
          <DialogDescription className="text-text-secondary">
            {labels} · inicio {injury.startDate} · {injury.cause}
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-3">
          <input name="injuryId" type="hidden" value={injury.id} />
          <div className="space-y-1.5">
            <Label htmlFor="injury-end-date">
              Fecha de fin <span className="text-danger">*</span>
            </Label>
            <DatePicker
              id="injury-end-date"
              min={injury.startDate}
              name="endDate"
              onChange={setEndDate}
              required
              value={endDate}
            />
          </div>

          <DialogFooter className="border-border-secondary bg-bg-secondary">
            <Button
              disabled={pending}
              onClick={() => onOpenChange(false)}
              type="button"
              variant="secondary"
            >
              Cancelar
            </Button>
            <Button disabled={pending} type="submit">
              {pending ? "Confirmando…" : "Confirmar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
