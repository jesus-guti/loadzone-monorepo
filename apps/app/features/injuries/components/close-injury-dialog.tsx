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
import { useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { closeInjury } from "../actions/injury-actions";
import type { InjuryListItem } from "../types";
import { useInjuryFormAction } from "./use-injury-form-action";

type CloseInjuryDialogProperties = {
  readonly injury: InjuryListItem | null;
  readonly todayCivil: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
};

export function CloseInjuryDialog({
  injury,
  todayCivil,
  open,
  onOpenChange,
}: CloseInjuryDialogProperties) {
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

        <CloseInjuryForm
          injury={injury}
          key={`${injury.id}:${open}`}
          onOpenChange={onOpenChange}
          todayCivil={todayCivil}
        />
      </DialogContent>
    </Dialog>
  );
}

function CloseInjuryForm({
  injury,
  todayCivil,
  onOpenChange,
}: Omit<CloseInjuryDialogProperties, "injury" | "open"> & {
  readonly injury: InjuryListItem;
}) {
  const [endDate, setEndDate] = useState<string>();
  const { formAction, pending } = useInjuryFormAction(closeInjury, () => {
    toast.success("Lesión dada de alta");
    onOpenChange(false);
  });

  return (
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
          value={endDate ?? todayCivil}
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
  );
}
