"use client";

import { useEffect } from "react";
import { savePlayerToken } from "@/app/lib/token-storage";

type TokenPersistenceProperties = {
  readonly token: string;
};

export function TokenPersistence({ token }: TokenPersistenceProperties) {
  useEffect(() => {
    savePlayerToken(token);

    if (!("serviceWorker" in navigator)) {
      return;
    }
    let active = true;
    navigator.serviceWorker.ready
      .then((registration) => {
        if (active) {
          registration.active?.postMessage({ type: "SET_TOKEN", token });
        }
      })
      .catch(() => {
        if (active) {
          console.warn(
            "Player link saved in the browser, but unavailable to the service worker."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  return null;
}
