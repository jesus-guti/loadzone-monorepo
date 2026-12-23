"use client";

import { BellIcon } from "@phosphor-icons/react/Bell";
import { BellSlashIcon } from "@phosphor-icons/react/BellSlash";
import type { PushConsentUiMode } from "@repo/database/reminder-consent";
import { Button } from "@repo/design-system/components/button";
import { useEffect, useState } from "react";

type PushPromptProperties = {
  readonly token: string;
  readonly apiUrl: string;
  readonly vapidPublicKey: string | undefined;
  readonly uiMode: PushConsentUiMode;
  readonly canSubscribe: boolean;
  readonly canOptOut: boolean;
};

type ClientSurface =
  | "loading"
  | "unsupported"
  | "denied"
  | "ready"
  | "missing_vapid";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function CalmNote({
  title,
  body,
}: {
  readonly title: string;
  readonly body: string;
}) {
  return (
    <div className="rounded-3xl bg-bg-secondary p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg-primary">
          <BellSlashIcon
            className="h-5 w-5 text-text-secondary"
            weight="regular"
          />
        </div>
        <div className="flex-1">
          <p className="font-medium text-sm text-text-primary">{title}</p>
          <p className="mt-1 text-text-secondary text-xs">{body}</p>
        </div>
      </div>
    </div>
  );
}

export function PushPrompt({
  token,
  apiUrl,
  vapidPublicKey,
  uiMode,
  canSubscribe,
  canOptOut,
}: PushPromptProperties) {
  const [surface, setSurface] = useState<ClientSurface>("loading");
  const [subscriptionEndpoint, setSubscriptionEndpoint] = useState<
    string | null
  >(null);
  const [status, setStatus] = useState<"idle" | "error" | "opted_out">("idle");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function checkSupport(): Promise<ClientSurface> {
      if (!("serviceWorker" in navigator && "PushManager" in window)) {
        return "unsupported";
      }
      if (!vapidPublicKey) {
        return "missing_vapid";
      }
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "denied"
      ) {
        return "denied";
      }
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      if (!cancelled) {
        setSubscriptionEndpoint(existing?.endpoint ?? null);
      }
      return "ready";
    }
    checkSupport()
      .then((next) => {
        if (!cancelled) {
          setSurface(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSurface("unsupported");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey]);

  if (surface === "loading") {
    return null;
  }

  if (surface === "unsupported" || surface === "missing_vapid") {
    return (
      <CalmNote
        body="En este dispositivo no se pueden activar recordatorios por ahora. Puedes seguir registrando tu bienestar aquí."
        title="Notificaciones no disponibles"
      />
    );
  }

  if (surface === "denied") {
    return (
      <CalmNote
        body="Si quieres recordatorios más adelante, actívalos en los ajustes del navegador. No pasa nada por dejarlo así."
        title="Permiso de notificaciones desactivado"
      />
    );
  }

  if (uiMode === "needs_guardian_consent" || uiMode === "blocked") {
    return (
      <CalmNote
        body={
          uiMode === "needs_guardian_consent"
            ? "Cuando el tutor haya dado su consentimiento, un adulto podrá activar los recordatorios en este dispositivo."
            : "Los recordatorios push no están disponibles para este jugador en este momento."
        }
        title="Recordatorios gestionados por el club"
      />
    );
  }

  const subscribedLocally = subscriptionEndpoint !== null;
  const showSubscribed =
    status !== "opted_out" && (uiMode === "subscribed" || subscribedLocally);
  const showOptOut = showSubscribed && (canOptOut || subscribedLocally);
  const showOptIn =
    !showSubscribed &&
    canSubscribe &&
    (uiMode === "offer_opt_in" || uiMode === "offer_assisted_adult");

  if (!(showOptIn || showOptOut || status === "opted_out")) {
    return null;
  }

  async function handleSubscribe() {
    setLoading(true);
    setStatus("idle");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        if (permission === "denied") {
          setSurface("denied");
        }
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      if (!vapidPublicKey) {
        setSurface("missing_vapid");
        return;
      }

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });

      const subJson = subscription.toJSON();

      const response = await fetch(`${apiUrl}/api/push/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          endpoint: subJson.endpoint,
          p256dh: subJson.keys?.p256dh,
          auth: subJson.keys?.auth,
        }),
      });

      if (!response.ok) {
        setStatus("error");
        await subscription.unsubscribe();
        return;
      }

      setSubscriptionEndpoint(subscription.endpoint);
    } catch {
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  async function handleUnsubscribe() {
    setLoading(true);
    setStatus("idle");
    try {
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const endpoint = existing?.endpoint ?? subscriptionEndpoint;
      if (!endpoint) {
        setStatus("error");
        return;
      }
      setSubscriptionEndpoint(endpoint);

      const response = await fetch(`${apiUrl}/api/push/unsubscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, endpoint }),
      });

      if (!response.ok) {
        setStatus("error");
        return;
      }

      if (existing && !(await existing.unsubscribe())) {
        setStatus("error");
        return;
      }

      setSubscriptionEndpoint(null);
      setStatus("opted_out");
    } catch {
      setStatus("error");
    } finally {
      setLoading(false);
    }
  }

  const action = showOptOut ? handleUnsubscribe : handleSubscribe;
  const actionLabel = showOptOut ? "Desactivar" : "Activar";
  const buttonLabel = loading ? "..." : actionLabel;
  const isAssisted = uiMode === "offer_assisted_adult";
  let title = "Activar notificaciones";
  let body = "Recibe recordatorios para rellenar tu registro diario.";
  if (status === "opted_out") {
    title = "Recordatorios desactivados en este dispositivo";
    body = showOptIn ? "Puedes volver a activarlos aquí." : "";
  } else if (showOptOut) {
    title = "Recordatorios activos";
    body = "Puedes desactivar los recordatorios push cuando quieras.";
  } else if (isAssisted) {
    title = "Activar recordatorios (adulto)";
    body =
      "Con el consentimiento del tutor, activa los recordatorios en este dispositivo (adulto presente).";
  }

  return (
    <div className="rounded-3xl bg-bg-secondary p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg-primary">
          <BellIcon className="h-5 w-5 text-text-brand" weight="regular" />
        </div>
        <div className="flex-1">
          <p
            aria-live="polite"
            className="font-medium text-sm text-text-primary"
          >
            {title}
          </p>
          {body.length > 0 && (
            <p className="mt-1 text-text-secondary text-xs">{body}</p>
          )}
          {status === "error" && (
            <p className="mt-1 text-text-secondary text-xs" role="alert">
              {showOptOut
                ? "No se pudieron desactivar los recordatorios. Inténtalo de nuevo."
                : "No se pudieron activar los recordatorios. Inténtalo de nuevo."}
            </p>
          )}
        </div>
        {showOptOut || showOptIn ? (
          <Button
            className="rounded-full border-border-secondary bg-bg-primary hover:bg-bg-tertiary"
            disabled={loading}
            onClick={action}
            size="sm"
            variant="outline"
          >
            {buttonLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
