import { PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@repo/design-system/components/badge";
import { buttonVariants } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import type { ReactElement } from "react";
import type { LineupEditorState } from "@/features/minutes/load-lineup-editor";
import { MatchLineupEditor } from "@/features/minutes/match-lineup-editor";
import { CancelSessionButton } from "@/features/sessions/components/cancel-session-button";
import { PrintButton } from "@/features/sessions/components/print-button";
import {
  type TrainingRecord,
  TrainingRecordForm,
} from "@/features/sessions/components/training-record-form";

const TYPE_LABEL = {
  TRAINING: "Entrenamiento",
  MATCH: "Partido",
  RECOVERY: "Recuperación",
  OTHER: "Otro",
} as const;

const STATUS_LABEL = {
  SCHEDULED: "Programada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
} as const;

const STATUS_VARIANT: Record<
  keyof typeof STATUS_LABEL,
  "default" | "secondary" | "destructive" | "outline"
> = {
  SCHEDULED: "outline",
  COMPLETED: "outline",
  CANCELLED: "destructive",
};

const STATUS_CLASS: Record<keyof typeof STATUS_LABEL, string> = {
  SCHEDULED: "text-text-secondary",
  COMPLETED: "border-success/30 text-success",
  CANCELLED: "",
};

type SessionType = keyof typeof TYPE_LABEL;
type SessionStatus = keyof typeof STATUS_LABEL;

export type SessionDetailModel = {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly location: string | null;
  readonly notes: string | null;
  readonly type: SessionType;
  readonly status: SessionStatus;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly seriesId: string | null;
  readonly preReminderMinutes: number | null;
  readonly postReminderMinutes: number | null;
};

type SessionDetailBodyProps = {
  readonly session: SessionDetailModel;
  readonly lineup: LineupEditorState | null;
  readonly training: TrainingRecord | null;
};

const TIME = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
});

export function SessionDetailBody({
  session,
  lineup,
  training,
}: SessionDetailBodyProps): ReactElement {
  const cancelled = session.status === "CANCELLED";

  return (
    <div className="flex flex-1 flex-col gap-5 pt-4">
      <header className="flex flex-col gap-2">
        <h2 className="font-semibold text-text-primary text-xl tracking-tight">
          {session.title}
        </h2>
        {session.description ? (
          <p className="text-sm text-text-secondary">{session.description}</p>
        ) : null}
        <p className="text-sm text-text-secondary">
          {TIME.format(session.startsAt)} - {TIME.format(session.endsAt)}
          {session.location ? ` · ${session.location}` : null}
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge className="text-text-secondary" variant="outline">
            {TYPE_LABEL[session.type]}
          </Badge>
          <Badge
            className={STATUS_CLASS[session.status]}
            variant={STATUS_VARIANT[session.status]}
          >
            {STATUS_LABEL[session.status]}
          </Badge>
          {session.seriesId ? (
            <Badge className="border-brand/30 text-brand" variant="outline">
              Sesión recurrente
            </Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {cancelled ? null : (
            <>
              <Link
                aria-label="Editar sesión"
                className={cn(
                  buttonVariants({ size: "icon", variant: "outline" }),
                  "size-11"
                )}
                href={`/sessions/${session.id}/edit`}
              >
                <PencilSimpleIcon className="size-4" />
              </Link>
              <CancelSessionButton sessionId={session.id} />
            </>
          )}
          <PrintButton />
        </div>
        {session.notes ? (
          <blockquote className="border-brand/40 border-l-2 pl-4 text-sm text-text-secondary">
            {session.notes}
          </blockquote>
        ) : null}
        <p className="text-text-tertiary text-xs tabular-nums">
          Recordatorios: pre {session.preReminderMinutes ?? 0} min · post{" "}
          {session.postReminderMinutes ?? 0} min
        </p>
      </header>

      {cancelled ? (
        <p className="pb-4 text-sm text-text-secondary">
          Sesión cancelada: solo lectura.
        </p>
      ) : null}
      {lineup === null ? null : (
        <div className="pb-4">
          <MatchLineupEditor {...lineup} />
        </div>
      )}
      {training === null ? null : (
        <TrainingRecordForm
          key={session.id}
          record={training}
          sessionId={session.id}
        />
      )}
    </div>
  );
}
