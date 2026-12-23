"use client";

import { SHARED_SESSION_MINUTES_DEFAULT } from "@repo/database/session-minutes";
import { Button } from "@repo/design-system/components/button";
import { type ReactElement, useState } from "react";
import { saveSharedMinutes } from "./actions";
import {
  MatchLineupEditor,
  type MatchLineupEditorProps,
} from "./match-lineup-editor";

type EditorProps = MatchLineupEditorProps & {
  readonly isMatch: boolean;
  readonly sharedMinutes: number | null;
};

export function MinutesEditor(props: EditorProps): ReactElement {
  const [shared, setShared] = useState(
    props.sharedMinutes ?? SHARED_SESSION_MINUTES_DEFAULT
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function saveTraining(): Promise<void> {
    setPending(true);
    setMessage(null);
    const failureMessage =
      "No se pudieron guardar los minutos. Vuelve a intentarlo.";
    try {
      const result = await saveSharedMinutes({
        sessionId: props.sessionId,
        sharedMinutes: shared,
      });
      setMessage(
        result.success ? "Minutos guardados" : (result.error ?? failureMessage)
      );
    } catch {
      setMessage(failureMessage);
    } finally {
      setPending(false);
    }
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
          <Button disabled={pending} onClick={saveTraining} type="button">
            Guardar minutos
          </Button>
        </div>
      )}
      {message ? <p className="text-sm">{message}</p> : null}
    </div>
  );
}
