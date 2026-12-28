"use client";

import {
  CheckInForm,
  type CheckInValues,
} from "@repo/check-in-form/check-in-form";
import type { PlayerFormTemplate } from "@repo/check-in-form/check-in-types";
import {
  type AgeBand,
  DEFAULT_AGE_BAND,
  isCareRelevantAnswer,
} from "@repo/check-in-form/focus-copy";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/design-system/components/alert-dialog";
import { Badge } from "@repo/design-system/components/badge";
import { toast } from "@repo/design-system/components/sonner";
import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { savePreSession } from "../actions/save-entry";

type PreSessionFormProperties = {
  readonly token: string;
  readonly date: string;
  readonly teamSessionId: string | null;
  readonly ageBand?: AgeBand;
  readonly template: PlayerFormTemplate | null;
  readonly onComplete: (result?: {
    careTriggered?: boolean;
    currentStreak?: number;
    restarted?: boolean;
  }) => void;
};

function sorenessKey(template: PlayerFormTemplate | null): string | null {
  return (
    template?.questions.find((question) => question.mappingKey === "soreness")
      ?.key ?? null
  );
}

export function PreSessionForm({
  token,
  date,
  teamSessionId,
  ageBand = DEFAULT_AGE_BAND,
  template,
  onComplete,
}: PreSessionFormProperties) {
  const [showPhysioAlert, setShowPhysioAlert] = useState(false);
  const [soreness, setSoreness] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, isPending] = useActionState(savePreSession, {
    success: false,
  });
  const sorenessField = sorenessKey(template);

  const handleValuesChange = useCallback(
    (values: CheckInValues) => {
      const value = sorenessField ? values[sorenessField] : null;
      setSoreness(typeof value === "number" ? value : null);
    },
    [sorenessField]
  );

  useEffect(() => {
    if (state.success) {
      if (state.careConfirm && state.careConfirmMessage) {
        toast.info(state.careConfirmMessage);
      } else if (state.physioAlert) {
        toast.info("Se programará una sesión de fisioterapia.");
      } else {
        toast.success("Pre-sesión guardada");
      }
      onComplete({
        careTriggered: isCareRelevantAnswer("soreness", soreness),
        currentStreak: state.currentStreak,
        restarted: state.restarted,
      });
    }
    if (state.error) {
      toast.error(state.error);
    }
  }, [state, onComplete, soreness]);

  if (!template) {
    return (
      <div className="rounded-3xl bg-bg-secondary p-6 text-center">
        <p className="text-danger text-sm">
          No hay formulario pre-sesión configurado para este equipo.
        </p>
      </div>
    );
  }

  return (
    <>
      <CheckInForm
        ageBand={ageBand}
        date={date}
        footerBadge={() =>
          soreness === 5 ? (
            <Badge className="bg-danger/15 text-danger" variant="secondary">
              Aviso fisio
            </Badge>
          ) : null
        }
        formAction={action}
        formRef={formRef}
        isPending={isPending}
        onBeforeSubmit={() => {
          if (soreness === 5) {
            setShowPhysioAlert(true);
            return false;
          }
          return true;
        }}
        onValuesChange={handleValuesChange}
        teamSessionId={teamSessionId}
        template={template}
        token={token}
      />

      <AlertDialog onOpenChange={setShowPhysioAlert} open={showPhysioAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aviso a fisioterapia</AlertDialogTitle>
            <AlertDialogDescription>
              Has marcado el nivel máximo de agujetas. Se programará una sesión
              con el fisio antes del entrenamiento. ¿Confirmas?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setShowPhysioAlert(false);
                formRef.current?.requestSubmit();
              }}
            >
              Confirmar y guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
