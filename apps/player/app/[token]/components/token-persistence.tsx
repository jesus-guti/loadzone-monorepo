"use client";

import { useEffect } from "react";
import { savePlayerToken } from "@/app/lib/token-storage";

type TokenPersistenceProperties = {
  readonly token: string;
};

export function TokenPersistence({ token }: TokenPersistenceProperties) {
  useEffect(() => {
    savePlayerToken(token);
  }, [token]);

  return null;
}
