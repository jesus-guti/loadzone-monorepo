"use client";

import { SHARED_SESSION_MINUTES_DEFAULT } from "@repo/database/session-minutes";
import { Button } from "@repo/design-system/components/button";
import { type ReactElement, useState } from "react";
import { saveMinutesPromptHour, saveSharedMinutes } from "./actions";
import { DEFAULT_PROMPT_HOUR } from "./derive";
import {
  MatchLineupEditor,
  type MatchLineupEditorProps,
} from "./match-lineup-editor";

type EditorProps = MatchLineupEditorProps & {
  readonly isMatch: boolean;
  readonly sharedMinutes: number | null;
  readonly promptHour: number;
};

export function MinutesEditor(props: EditorProps): ReactElement {
  const [shared, setShared] = useState(
    props.sharedMinutes ?? SHARED_SESSION_MINUTES_DEFAULT
  );
  const [hour, setHour] = useState(props.promptHour || DEFAULT_PROMPT_HOUR);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function saveTraining(): Promise<void> {
    setPending(true);
    const result = await saveSharedMinutes({
      sessionId: props.sessionId,
      sharedMinutes: shared,
    });
    setPending(false);
    setMessage(
      result.success ? "Minutos guardados" : (result.error ?? "Error")
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {props.isMatch ? (
        <MatchLineupEditor {...props} />
      ) : (
        <div className="flex items-center gap-3">
          <Button
            onClick={() => setShared((value) => Math.max(1, value - 5))}
            type="button"
            variant="outline"
          >
            −5
          </Button>
          <input
            className="h-10 w-20 rounded-sm border border-border-secondary px-3 text-center"
            max={300}
            min={1}
            onChange={(event) => setShared(Number(event.target.value))}
            type="number"
            value={shared}
          />
          <Button
            onClick={() => setShared((value) => Math.min(300, value + 5))}
            type="button"
            variant="outline"
          >
            +5
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              saveTraining().catch(() => setMessage("Error"));
            }}
            type="button"
          >
            Guardar minutos
          </Button>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-text-secondary">
        Avisar a partir de las
        <input
          className="h-10 w-16 rounded-sm border border-border-secondary px-2"
          max={23}
          min={0}
          onChange={(event) => setHour(Number(event.target.value))}
          type="number"
          value={hour}
        />
        <Button
          onClick={() => {
            saveMinutesPromptHour({ promptHour: hour })
              .then((result) => {
                setMessage(
                  result.success ? "Hora guardada" : (result.error ?? "Error")
                );
              })
              .catch(() => setMessage("Error"));
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          Guardar hora
        </Button>
      </label>
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}
