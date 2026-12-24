"use client";

import { CheckInForm } from "@repo/check-in-form/check-in-form";
import type { PlayerFormTemplate } from "@repo/check-in-form/check-in-types";
import { type AgeBand, DEFAULT_AGE_BAND } from "@repo/check-in-form/focus-copy";
import { toast } from "@repo/design-system/components/sonner";
import { useActionState, useEffect, useRef } from "react";
import { savePostSession } from "../actions/save-entry";

type PostSessionFormProperties = {
  readonly token: string;
  readonly date: string;
  readonly teamSessionId: string | null;
  readonly ageBand?: AgeBand;
  readonly template: PlayerFormTemplate | null;
  readonly onComplete: (result?: {
    currentStreak?: number;
    restarted?: boolean;
  }) => void;
};

export function PostSessionForm({
  token,
  date,
  teamSessionId,
  ageBand = DEFAULT_AGE_BAND,
  template,
  onComplete,
}: PostSessionFormProperties) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, isPending] = useActionState(savePostSession, {
    success: false,
  });

  useEffect(() => {
    if (state.success) {
      if (state.careConfirm && state.careConfirmMessage) {
        toast.info(state.careConfirmMessage);
      } else {
        toast.success("Post-sesión guardada");
      }
      onComplete({
        currentStreak: state.currentStreak,
        restarted: state.restarted,
      });
    }
    if (state.error) {
      toast.error(state.error);
    }
  }, [state, onComplete]);

  if (!template) {
    return (
      <div className="rounded-3xl bg-bg-secondary p-6 text-center">
        <p className="text-danger text-sm">
          No hay formulario post-sesión configurado para este equipo.
        </p>
      </div>
    );
  }

  return (
    <CheckInForm
      ageBand={ageBand}
      date={date}
      formAction={action}
      formRef={formRef}
      isPending={isPending}
      teamSessionId={teamSessionId}
      template={template}
      token={token}
    />
  );
}
