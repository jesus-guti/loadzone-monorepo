import type { ReactNode } from "react";

type SettingsContentProperties = {
  readonly children: ReactNode;
};

/**
 * Content column geometry: centered max-w-[640px] column. Horizontal
 * padding lives on the outer wrapper so the column keeps its full width
 * when centered. Do not put w-full on the same node as horizontal
 * margins — width:100% + mx-* overflows the overflow-x-hidden inset.
 * A page marked `data-settings-wide` gets room for a side column from xl.
 */
export function SettingsContent({ children }: SettingsContentProperties) {
  return (
    <div className="mb-16 px-10 pt-2">
      <div className="mx-auto min-w-0 max-w-[640px] xl:has-[[data-settings-wide]]:max-w-[984px]">
        {children}
      </div>
    </div>
  );
}
