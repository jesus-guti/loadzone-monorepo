import { Badge } from "@repo/design-system/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/design-system/components/card";
import type { ReactElement } from "react";
import type { LineupEditorState } from "@/features/minutes/load-lineup-editor";
import { MatchLineupEditor } from "@/features/minutes/match-lineup-editor";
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

function formatDateRange(startsAt: Date, endsAt: Date): string {
  const dateFormatter = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const timeFormatter = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${dateFormatter.format(startsAt)} · ${timeFormatter.format(
    startsAt
  )} - ${timeFormatter.format(endsAt)}`;
}

export function SessionDetailBody({
  session,
  lineup,
  training,
}: SessionDetailBodyProps): ReactElement {
  return (
    <div className="grid flex-1 gap-6 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <Card className="bevel-card rounded-lg border-border-tertiary bg-bg-primary p-5">
          <CardHeader className="px-0 pb-0">
            <CardTitle className="font-semibold text-text-primary text-xl tracking-tight">
              {session.title}
            </CardTitle>
            {session.description ? (
              <p className="text-sm text-text-secondary">
                {session.description}
              </p>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3 px-0 pb-0">
            <p className="mt-2 text-sm text-text-secondary">
              {formatDateRange(session.startsAt, session.endsAt)}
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
            {session.notes ? (
              <blockquote className="mt-3 border-brand/40 border-l-2 pl-4 text-sm text-text-secondary">
                {session.notes}
              </blockquote>
            ) : null}
          </CardContent>
        </Card>

        {lineup === null ? null : <MatchLineupEditor {...lineup} />}
        {training === null ? null : (
          <TrainingRecordForm
            key={session.id}
            record={training}
            sessionId={session.id}
          />
        )}
      </div>

      <aside className="space-y-4">
        <Card className="bevel-card rounded-lg border-border-tertiary bg-bg-primary p-5">
          <CardHeader className="px-0 pb-0">
            <CardTitle className="font-semibold text-base text-text-primary">
              Recordatorios
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 px-0 pb-0 text-sm">
            <div className="mt-4 flex items-center justify-between">
              <span className="text-text-secondary">Pre-sesión</span>
              <span className="text-text-tertiary tabular-nums">
                {session.preReminderMinutes ?? 0} min
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Post-sesión</span>
              <span className="text-text-tertiary tabular-nums">
                {session.postReminderMinutes ?? 0} min
              </span>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
