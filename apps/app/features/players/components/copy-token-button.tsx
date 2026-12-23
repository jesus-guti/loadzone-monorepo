"use client";

import { CopyLinkButton } from "@/components/copy-link-button";

type CopyTokenButtonProperties = {
  readonly token: string;
};

export function CopyTokenButton({ token }: CopyTokenButtonProperties) {
  const playerUrl =
    typeof window !== "undefined"
      ? `${window.location.origin.replace("app.", "player.")}/${token}`
      : `/${token}`;

  return <CopyLinkButton href={playerUrl} iconOnly key={playerUrl} />;
}
