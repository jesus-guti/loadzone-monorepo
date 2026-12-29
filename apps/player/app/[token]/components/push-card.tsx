"use client";

import { BellIcon } from "@phosphor-icons/react/Bell";
import { BellSlashIcon } from "@phosphor-icons/react/BellSlash";
import { Button } from "@repo/design-system/components/button";
import { isIos } from "../../lib/platform";
import type { PushDevice, PushNotice } from "./use-push-device";

type CardAction = {
  readonly label: string;
  readonly run: () => Promise<void> | void;
  readonly pendingLabel?: string;
};

type CardContent = {
  readonly title: string;
  readonly body: string;
  readonly available: boolean;
  readonly actions: readonly CardAction[];
};

const NOTICE_COPY: Record<PushNotice, string> = {
  test_sending: "Enviando una prueba…",
  test_sent: "Prueba enviada. Te llegará en unos segundos.",
  test_failed: "No se pudo enviar la prueba. Inténtalo de nuevo.",
  enable_failed: "No se pudieron activar. Inténtalo de nuevo.",
  disable_failed: "No se pudieron desactivar. Inténtalo de nuevo.",
};

const MANAGED_TITLE = "Notificaciones gestionadas por el club";

function cardContent({
  offer,
  state,
  enable,
  dismiss,
  disable,
  sendTest,
}: PushDevice): CardContent {
  if (offer === "blocked") {
    return {
      title: MANAGED_TITLE,
      body: "No están disponibles para este jugador en este momento.",
      available: false,
      actions: [],
    };
  }
  if (offer === "needs_guardian") {
    return {
      title: MANAGED_TITLE,
      body: "Cuando el tutor haya dado su consentimiento, un adulto podrá activarlas en este dispositivo.",
      available: false,
      actions: [],
    };
  }
  const notNow = { label: "Ahora no", run: dismiss };
  switch (state.kind) {
    case "install_required":
      return {
        title: "Notificaciones en tu iPhone o iPad",
        body: "Añade LoadZone a la pantalla de inicio desde Compartir y ábrela desde el icono para activarlas.",
        available: false,
        actions: [],
      };
    case "unsupported":
      return {
        title: "Este navegador no admite notificaciones",
        body: "Abre tu enlace en Chrome o actualiza tu iPhone a iOS 16.4 o posterior.",
        available: false,
        actions: [],
      };
    case "denied":
      return {
        title: "Notificaciones bloqueadas",
        body: isIos()
          ? "Actívalas en Ajustes > Notificaciones > LoadZone y vuelve aquí."
          : "Permítelas en los ajustes del sitio de tu navegador y vuelve aquí.",
        available: false,
        actions: state.wasOn ? [notNow] : [],
      };
    case "off":
      return {
        title: "Activa las notificaciones",
        body:
          offer === "adult"
            ? "Con el consentimiento del tutor, un adulto puede activarlas en este dispositivo."
            : "Recibe los avisos de tu equipo en este dispositivo.",
        available: true,
        actions: [
          ...(state.declined ? [] : [notNow]),
          {
            label: "Activar",
            pendingLabel: "Activando…",
            run: enable,
          },
        ],
      };
    case "lost":
      return {
        title: "Este dispositivo ya no recibe notificaciones",
        body: "Vuelve a activarlas con un toque.",
        available: true,
        actions: [
          notNow,
          {
            label: "Reactivar",
            pendingLabel: "Activando…",
            run: enable,
          },
        ],
      };
    case "on":
      return {
        title: "Notificaciones activas",
        body: "Este dispositivo recibe los avisos de tu equipo.",
        available: true,
        actions: [
          { label: "Enviar prueba", run: () => sendTest(state.endpoint) },
          { label: "Desactivar", run: () => disable(state.endpoint) },
        ],
      };
    default:
      return state satisfies never;
  }
}

export function PushCard({ device }: { readonly device: PushDevice }) {
  const { title, body, available, actions } = cardContent(device);
  const Icon = available ? BellIcon : BellSlashIcon;

  return (
    <div className="rounded-3xl bg-bg-secondary p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg-primary">
          <Icon
            className={
              available
                ? "h-5 w-5 text-text-brand"
                : "h-5 w-5 text-text-secondary"
            }
            weight="regular"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p
            aria-live="polite"
            className="font-medium text-sm text-text-primary"
          >
            {title}
          </p>
          <p className="mt-1 text-text-secondary text-xs">{body}</p>
          {device.notice ? (
            <p
              className="mt-1 text-text-secondary text-xs"
              role={device.notice.endsWith("_failed") ? "alert" : "status"}
            >
              {NOTICE_COPY[device.notice]}
            </p>
          ) : null}
        </div>
      </div>
      {actions.length > 0 ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {actions.map((action) => (
            <Button
              className={
                action.pendingLabel
                  ? "rounded-full px-4"
                  : "rounded-full border-border-secondary bg-bg-primary px-4 hover:bg-bg-tertiary"
              }
              disabled={device.pending}
              key={action.label}
              onClick={action.run}
              size="lg"
              type="button"
              variant={action.pendingLabel ? "default" : "outline"}
            >
              {device.pending
                ? (action.pendingLabel ?? action.label)
                : action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
