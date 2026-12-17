"use server";

import { getCurrentStaffContext } from "@/lib/auth-context";
import { loadTeamWellnessCsvGroups } from "../lib/load-team-wellness-csv-rows";
import {
  buildWellnessCsvFilename,
  formatTeamWellnessCsv,
  isExportDateRangeValid,
} from "../lib/team-wellness-csv";

export type ExportTeamWellnessCsvResult =
  | {
      ok: true;
      /** One file per Questionnaire Version in the range; Versions are never mixed. */
      files: Array<{ filename: string; csv: string }>;
    }
  | { ok: false; error: string };

export async function exportTeamWellnessCsv(
  from: string,
  to: string
): Promise<ExportTeamWellnessCsvResult> {
  const staffContext = await getCurrentStaffContext();
  const team = staffContext?.activeTeam;
  if (!team) {
    return { ok: false, error: "No autorizado." };
  }

  if (!isExportDateRangeValid(from, to)) {
    return { ok: false, error: "El rango de fechas no es válido." };
  }

  const groups = await loadTeamWellnessCsvGroups(team.id, from, to);
  if (groups.length === 0) {
    return {
      ok: true,
      files: [
        {
          filename: buildWellnessCsvFilename(team.name, from, to),
          csv: formatTeamWellnessCsv([]),
        },
      ],
    };
  }
  const split = groups.length > 1;
  return {
    ok: true,
    files: groups.map((group) => ({
      filename: buildWellnessCsvFilename(
        team.name,
        from,
        to,
        split ? (group.versionNumber ?? undefined) : undefined
      ),
      csv: formatTeamWellnessCsv(group.rows, group.extraColumns),
    })),
  };
}
