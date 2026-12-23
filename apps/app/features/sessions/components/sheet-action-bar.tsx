import type { ReactElement, ReactNode } from "react";

/** Primary actions, stuck to the bottom of the session sheet. */
export function SheetActionBar({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2 border-border-secondary border-t bg-bg-primary py-3 md:flex-row md:items-center md:justify-end">
      {children}
    </div>
  );
}
