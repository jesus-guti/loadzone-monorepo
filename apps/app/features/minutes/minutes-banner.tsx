import { database } from "@repo/database";
import {
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import Link from "next/link";
import type { ReactElement } from "react";
import {
  DEFAULT_PROMPT_HOUR,
  shouldPromptMinutes,
} from "@/features/minutes/derive";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { teamTimezoneSchema } from "@/lib/team-timezone";

function teamHour(timeZone: string, now: Date): number {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
  }).format(now);
  return Number(formatted);
}

export async function MinutesBanner(): Promise<ReactElement | null> {
  const staff = await getCurrentStaffContext();
  const team = staff?.activeTeam;
  if (!team) {
    return null;
  }
  const timezone = teamTimezoneSchema.safeParse(team.timezone);
  if (!timezone.success) {
    return (
      <div className="border-border-secondary border-b bg-bg-secondary px-4 py-3 text-sm">
        Los avisos de minutos requieren una zona horaria válida.{" "}
        <Link className="text-brand underline" href="/settings/equipo">
          Corregir la zona horaria del equipo
        </Link>
      </div>
    );
  }
  const timeZone = timezone.data;
  const now = new Date();
  const today = toCivilDateString(now, timeZone);
  const windowStart = civilDateToUtcMidnight(today);
  windowStart.setUTCDate(windowStart.getUTCDate() - 1);
  const windowEnd = civilDateToUtcMidnight(today);
  windowEnd.setUTCDate(windowEnd.getUTCDate() + 2);
  const rows = await database.teamSession.findMany({
    where: {
      teamId: team.id,
      startsAt: { gte: windowStart, lt: windowEnd },
    },
    select: {
      id: true,
      title: true,
      type: true,
      status: true,
      startsAt: true,
      sharedMinutes: true,
      lineup: { select: { id: true } },
    },
    orderBy: { startsAt: "asc" },
  });
  const todayRows = rows.filter(
    (row) => toCivilDateString(row.startsAt, timeZone) === today
  );
  const promptHour = team.minutesPromptHour ?? DEFAULT_PROMPT_HOUR;
  const visible = shouldPromptMinutes({
    hour: teamHour(timeZone, now),
    promptHour,
    sessions: todayRows.map((row) => ({
      cancelled: row.status === "CANCELLED",
      type: row.type,
      sharedMinutes: row.sharedMinutes,
      hasLineup: row.lineup !== null,
    })),
  });
  if (!visible) {
    return null;
  }
  const pending = todayRows.filter((row) => {
    if (row.status === "CANCELLED") {
      return false;
    }
    if (row.type === "MATCH") {
      return row.lineup === null;
    }
    return row.sharedMinutes === null;
  });
  return (
    <div className="border-border-secondary border-b bg-bg-secondary px-4 py-3">
      <p className="font-medium text-sm">Faltan los minutos de hoy</p>
      <ul className="mt-2 flex flex-col gap-1">
        {pending.map((row) => (
          <li key={row.id}>
            <Link
              className="text-brand text-sm underline"
              href={`/sessions/${row.id}/minutos`}
            >
              {row.type === "MATCH" ? "Alinear" : "Minutos"} · {row.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
