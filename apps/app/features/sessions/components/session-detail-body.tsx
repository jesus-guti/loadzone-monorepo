import { PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@repo/design-system/components/badge";
import { buttonVariants } from "@repo/design-system/components/button";
import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import type { ReactElement } from "react";
import {
  MatchLineupEditor,
  type MatchLineupEditorProps,
} from "@/features/minutes/match-lineup-editor";
import {
  type SessionTests,
  SessionTestsSection,
} from "@/features/physical-tests/session-tests-section";
import { CancelSessionButton } from "@/features/sessions/components/cancel-session-button";
import { DeleteSessionButton } from "@/features/sessions/components/delete-session-button";
import {
  type ExternalLoadRow,
  ExternalLoadSection,
} from "@/features/sessions/components/external-load-section";
import { PrintButton } from "@/features/sessions/components/print-button";
import { SessionSection } from "@/features/sessions/components/session-section";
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
  readonly sharedMinutes: number | null;
  readonly externalLoads: readonly ExternalLoadRow[];
};

type SessionDetailBodyProps = {
  readonly session: SessionDetailModel;
  readonly lineup: MatchLineupEditorProps | null;
  readonly training: TrainingRecord | null;
  readonly tests: SessionTests;
};

const TIME = new Intl.DateTimeFormat("es-ES", {
  hour: "2-digit",
  minute: "2-digit",
});

export function SessionDetailBody({
  session,
  lineup,
  training,
  tests,
}: SessionDetailBodyProps): ReactElement {
  const cancelled = session.status === "CANCELLED";
  const offersTests =
    !cancelled && (session.type !== "MATCH" || tests.kinds.length > 0);
  const testSection = offersTests ? (
    <SessionSection title="Test">
      <SessionTestsSection sessionId={session.id} tests={tests} />
    </SessionSection>
  ) : null;
  const secondary = (
    <footer className="flex flex-wrap items-center justify-between gap-2 pb-3">
      <p className="text-text-tertiary text-xs tabular-nums">
        Recordatorios: pre {session.preReminderMinutes ?? 0} min · post{" "}
        {session.postReminderMinutes ?? 0} min
      </p>
      <div className="flex flex-wrap gap-2 print:hidden">
        {cancelled ? null : <CancelSessionButton sessionId={session.id} />}
        <PrintButton />
        <DeleteSessionButton sessionId={session.id} title={session.title} />
      </div>
    </footer>
  );

  return (
    <div className="flex flex-1 flex-col gap-4 pt-3">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 break-words font-semibold text-base text-text-primary">
            {session.title}
          </h2>
          {cancelled ? null : (
            <Link
              aria-label="Editar sesión"
              className={cn(
                buttonVariants({ size: "icon", variant: "ghost" }),
                "size-9 md:size-8 print:hidden"
              )}
              href={`/sessions/${session.id}/edit`}
            >
              <PencilSimpleIcon className="size-4" />
            </Link>
          )}
        </div>
        {session.description ? (
          <p className="text-sm text-text-secondary">{session.description}</p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-text-secondary text-xs tabular-nums">
            {TIME.format(session.startsAt)} - {TIME.format(session.endsAt)}
            {session.location ? ` · ${session.location}` : null}
          </p>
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
          <blockquote className="border-brand/40 border-l-2 pl-4 text-sm text-text-secondary">
            {session.notes}
          </blockquote>
        ) : null}
      </header>

      {cancelled ? (
        <p className="text-sm text-text-secondary">
          Sesión cancelada: solo lectura.
        </p>
      ) : null}
      {lineup === null ? null : <MatchLineupEditor {...lineup} />}
      <ExternalLoadSection
        cancelled={cancelled}
        key={`external-load:${session.id}`}
        rows={session.externalLoads}
        sessionId={session.id}
        sharedMinutes={session.sharedMinutes}
        type={session.type}
      />
      {training === null ? (
        <>
          {testSection}
          {secondary}
        </>
      ) : (
        <TrainingRecordForm
          key={session.id}
          record={training}
          sessionId={session.id}
        >
          {testSection}
          {secondary}
        </TrainingRecordForm>
      )}
    </div>
  );
}
