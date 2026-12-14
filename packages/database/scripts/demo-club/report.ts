import type { DemoPlanSummary } from "./generate";
import type { TeardownReport } from "./teardown-core";

export function formatTeardown(report: TeardownReport): string[] {
  const lines: string[] = [];
  if (report.club) {
    lines.push(
      `${report.dryRun ? "Would delete" : "Deleted"} club "${report.club.name}" (${report.club.slug}) and:`
    );
    for (const [step, count] of Object.entries(report.counts)) {
      if (count > 0) {
        lines.push(`  ${step}: ${count}`);
      }
    }
  } else {
    lines.push("No demo club found.");
  }
  for (const user of report.usersToDelete) {
    lines.push(
      `${report.dryRun ? "Would delete" : "Deleted"} demo user ${user.email}`
    );
  }
  for (const kept of report.usersKept) {
    lines.push(`Kept user ${kept.email} (${kept.reason}).`);
  }
  return lines;
}

export function formatSummary(summary: DemoPlanSummary): string[] {
  return Object.entries(summary).map(([name, count]) => `  ${name}: ${count}`);
}
