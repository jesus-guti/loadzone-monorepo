"use client";

import { useEffect } from "react";

import { shouldRegisterPlayerServiceWorker } from "../../lib/player-sw-policy";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    if (!shouldRegisterPlayerServiceWorker(process.env.NODE_ENV)) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(
            registrations.map((registration) => registration.unregister())
          )
        )
        .catch((error) => {
          console.warn(
            "Could not unregister development service workers. Old assets may still be served.",
            error
          );
        });
      if (!("caches" in window)) {
        return;
      }
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
        .catch((error) => {
          console.warn("Could not clear the development asset cache.", error);
        });
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn(
        "Service worker registration failed. Offline access and push are unavailable.",
        error
      );
    });
  }, []);

  return null;
}
