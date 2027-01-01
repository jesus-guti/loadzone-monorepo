"use client";

import { Button } from "@repo/design-system/components/button";
import { type ChangeEvent, type ReactElement, useRef, useState } from "react";
import {
  type CatapultPreview,
  previewCatapult,
} from "../actions/catapult-actions";
import { CatapultImportDialog } from "./catapult-import-dialog";

const READ_FAILED = "No se pudo leer el archivo. Vuelve a elegirlo.";

type Draft = {
  readonly id: number;
  readonly csv: string;
  readonly preview: CatapultPreview;
};

export function CatapultImportButton({
  sessionId,
}: {
  readonly sessionId: string;
}): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const picks = useRef(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const csv = await file.text();
      const result = await previewCatapult({ sessionId, csv });
      if (result.success) {
        picks.current += 1;
        setDraft({ id: picks.current, csv, preview: result.preview });
        setOpen(true);
      } else {
        setError(result.error);
      }
    } catch {
      setError(READ_FAILED);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {error ? (
        <p className="text-danger text-xs" role="alert">
          {error}
        </p>
      ) : null}
      <Button
        className="h-9 text-xs md:h-8"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        ref={buttonRef}
        size="sm"
        type="button"
        variant="outline"
      >
        {pending ? "Leyendo…" : "Importar Catapult"}
      </Button>
      <input
        accept=".csv,text/csv"
        aria-label="Archivo CSV de Catapult"
        className="hidden"
        onChange={read}
        ref={inputRef}
        type="file"
      />
      {draft ? (
        <CatapultImportDialog
          csv={draft.csv}
          finalFocus={buttonRef}
          key={draft.id}
          onClose={() => setOpen(false)}
          open={open}
          preview={draft.preview}
          sessionId={sessionId}
        />
      ) : null}
    </div>
  );
}
