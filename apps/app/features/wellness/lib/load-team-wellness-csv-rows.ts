import { database } from "@repo/database";
import {
  CHECK_IN_FORMS,
  resolveMetricSourceForms,
} from "@repo/database/check-in-questionnaire";
import {
  type LoadedVersion,
  loadQuestionnaireVersion,
  versionToDraft,
} from "@repo/database/check-in-questionnaire-store";
import {
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import type {
  TeamWellnessCsvExtraColumn,
  TeamWellnessCsvRow,
} from "./team-wellness-csv";

function toIsoOrNull(value: Date | null): string | null {
  if (value === null) {
    return null;
  }
  return value.toISOString();
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  return Number(value);
}

/** One CSV file: rows of a single Questionnaire Version (never mixed). */
export type TeamWellnessCsvGroup = {
  versionNumber: number | null;
  extraColumns: TeamWellnessCsvExtraColumn[];
  rows: TeamWellnessCsvRow[];
};

const FORM_SUFFIX = { PRE: "antes", POST: "después" } as const;

/**
 * Columns beyond the fixed metric set: every Custom Question, plus a metric's
 * second placement (the one that does not feed the DailyEntry column).
 */
export function versionExtraColumns(
  version: LoadedVersion
): TeamWellnessCsvExtraColumn[] {
  const sources = resolveMetricSourceForms(versionToDraft(version));
  const onBoth = new Set(
    version.forms.PRE.filter((item) =>
      version.forms.POST.some((other) => other.questionKey === item.questionKey)
    ).map((item) => item.questionKey)
  );
  return CHECK_IN_FORMS.flatMap((form) =>
    version.forms[form]
      .filter(
        (item) => item.metricKey === null || sources[item.metricKey] !== form
      )
      .map((item) => ({
        id: item.id,
        header: onBoth.has(item.questionKey)
          ? `${item.label} (${FORM_SUFFIX[form]})`
          : item.label,
      }))
  );
}

/** Option labels per item, so single-choice answers export as text, not ids. */
export function versionOptionLabels(
  version: LoadedVersion
): Map<string, Map<string, string>> {
  const labels = new Map<string, Map<string, string>>();
  for (const form of CHECK_IN_FORMS) {
    for (const item of version.forms[form]) {
      if (item.options && item.options.length > 0) {
        labels.set(
          item.id,
          new Map(item.options.map((option) => [option.value, option.label]))
        );
      }
    }
  }
  return labels;
}

export function answerText(
  value: unknown,
  optionLabels?: Map<string, string>
): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "Sí" : "No";
  }
  if (typeof value === "string" && optionLabels?.has(value)) {
    return optionLabels.get(value) ?? value;
  }
  return String(value);
}

export async function loadTeamWellnessCsvGroups(
  teamId: string,
  from: string,
  to: string
): Promise<TeamWellnessCsvGroup[]> {
  const entries = await database.dailyEntry.findMany({
    where: {
      date: {
        gte: civilDateToUtcMidnight(from),
        lte: civilDateToUtcMidnight(to),
      },
      player: {
        teamId,
      },
    },
    orderBy: [{ date: "asc" }, { player: { name: "asc" } }],
    select: {
      date: true,
      recovery: true,
      energy: true,
      soreness: true,
      sleepHours: true,
      sleepQuality: true,
      rpe: true,
      duration: true,
      physioAlert: true,
      preFilledAt: true,
      postFilledAt: true,
      questionnaireVersionId: true,
      answers: { select: { itemId: true, value: true } },
      player: {
        select: {
          name: true,
        },
      },
      season: {
        select: {
          name: true,
        },
      },
    },
  });

  const versionIds = [
    ...new Set(
      entries.flatMap((entry) =>
        entry.questionnaireVersionId ? [entry.questionnaireVersionId] : []
      )
    ),
  ];
  const versions = new Map<string, LoadedVersion>();
  const optionLabels = new Map<string, Map<string, string>>();
  for (const id of versionIds) {
    const version = await loadQuestionnaireVersion(database, id);
    if (version) {
      versions.set(id, version);
      for (const [itemId, labels] of versionOptionLabels(version)) {
        optionLabels.set(itemId, labels);
      }
    }
  }

  const groups = new Map<string, TeamWellnessCsvGroup>();
  for (const entry of entries) {
    const version = entry.questionnaireVersionId
      ? (versions.get(entry.questionnaireVersionId) ?? null)
      : null;
    const groupKey = version?.id ?? "none";
    let group = groups.get(groupKey);
    if (!group) {
      group = {
        versionNumber: version?.number ?? null,
        extraColumns: version ? versionExtraColumns(version) : [],
        rows: [],
      };
      groups.set(groupKey, group);
    }
    const extras: Record<string, string> = {};
    for (const answer of entry.answers) {
      extras[answer.itemId] = answerText(
        answer.value,
        optionLabels.get(answer.itemId)
      );
    }
    group.rows.push({
      playerName: entry.player.name,
      date: toCivilDateString(entry.date, "UTC"),
      seasonName: entry.season.name,
      recovery: entry.recovery,
      energy: entry.energy,
      soreness: entry.soreness,
      sleepHours: toNumberOrNull(entry.sleepHours),
      sleepQuality: entry.sleepQuality,
      rpe: entry.rpe,
      duration: entry.duration,
      physioAlert: entry.physioAlert,
      preFilledAt: toIsoOrNull(entry.preFilledAt),
      postFilledAt: toIsoOrNull(entry.postFilledAt),
      extras,
    });
  }

  return [...groups.values()].sort(
    (left, right) => (left.versionNumber ?? 0) - (right.versionNumber ?? 0)
  );
}

/** All rows in the range, fixed columns only (kept for callers that predate Versions). */
export async function loadTeamWellnessCsvRows(
  teamId: string,
  from: string,
  to: string
): Promise<TeamWellnessCsvRow[]> {
  const groups = await loadTeamWellnessCsvGroups(teamId, from, to);
  return groups
    .flatMap((group) => group.rows)
    .map(({ extras: _extras, ...row }) => row)
    .sort((left, right) =>
      left.date === right.date
        ? left.playerName.localeCompare(right.playerName, "es")
        : left.date.localeCompare(right.date)
    );
}
