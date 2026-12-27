"use client";

import { PrinterIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@repo/design-system/components/button";

export function PrintButton() {
  return (
    <Button
      className="h-9 text-xs md:h-8"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.print();
        }
      }}
      size="sm"
      type="button"
      variant="outline"
    >
      <PrinterIcon className="mr-1 size-4" />
      Imprimir
    </Button>
  );
}
