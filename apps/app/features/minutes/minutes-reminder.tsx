"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { sessionOpenHref } from "@/lib/session-href";

type MinutesReminderProps = {
  readonly rows: readonly { readonly id: string; readonly label: string }[];
};

/** Today's sessions still missing minutes, minus the one already open. */
export function MinutesReminder({
  rows,
}: MinutesReminderProps): ReactElement | null {
  const pathname = usePathname();
  const pending = rows.filter((row) => {
    const href = sessionOpenHref(row.id);
    return pathname !== href && !pathname.startsWith(`${href}/`);
  });
  if (pending.length === 0) {
    return null;
  }
  return (
    <div className="border-border-secondary border-b bg-bg-secondary px-4 py-3">
      <p className="font-medium text-sm">Faltan los minutos de hoy</p>
      <ul className="mt-2 flex flex-col gap-1">
        {pending.map((row) => (
          <li key={row.id}>
            <Link
              className="text-brand text-sm underline"
              href={sessionOpenHref(row.id)}
            >
              {row.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
