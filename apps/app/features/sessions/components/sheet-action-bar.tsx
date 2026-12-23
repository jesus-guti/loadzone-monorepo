import type { ReactElement, ReactNode } from "react";

/** Primary actions, stuck to the bottom of the session sheet. */
export function SheetActionBar({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className="sticky bottom-0 z-10 mt-auto flex @2xl:flex-row flex-col @2xl:items-center @2xl:justify-end gap-2 border-border-secondary border-t bg-bg-primary py-3">
      {children}
    </div>
  );
}
