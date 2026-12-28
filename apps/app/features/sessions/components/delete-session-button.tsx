"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@repo/design-system/components/alert-dialog";
import { Button } from "@repo/design-system/components/button";
import { toast } from "@repo/design-system/components/sonner";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteSession } from "../actions/session-actions";

type DeleteSessionButtonProps = {
  readonly sessionId: string;
  readonly title: string;
};

export function DeleteSessionButton({
  sessionId,
  title,
}: DeleteSessionButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function confirmDelete(): void {
    startTransition(async () => {
      const result = await deleteSession(sessionId);
      if (result.success && result.href) {
        toast.success("Sesión eliminada");
        router.push(result.href);
      } else {
        toast.error(result.error ?? "No se pudo eliminar la sesión.");
      }
    });
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            className="h-9 text-xs md:h-8"
            size="sm"
            type="button"
            variant="destructive"
          >
            Eliminar sesión
          </Button>
        }
      />
      <AlertDialogContent className="bg-bg-primary text-text-primary">
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar «{title}»?</AlertDialogTitle>
          <AlertDialogDescription className="text-text-secondary">
            Se borrarán también su asistencia, minutos, alineación y tests
            previstos. Los check-ins de los jugadores se conservan. Esta acción
            no se puede deshacer.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Volver</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={confirmDelete}
            variant="destructive"
          >
            {isPending ? "Eliminando..." : "Eliminar sesión"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
