import { database } from "@repo/database";
import {
  ensureLiveQuestionnaireVersion,
  listQuestionnaireVersions,
  loadQuestionnaireVersion,
  versionToDraft,
} from "@repo/database/check-in-questionnaire-store";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WellnessSettingsForm } from "@/features/settings/components/wellness-settings-form";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "Wellness | Configuración | LoadZone",
};

export default async function WellnessSettingsPage() {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }
  const teamId = staffContext.activeTeam.id;

  const liveVersionId = await ensureLiveQuestionnaireVersion(database, teamId);
  const [liveVersion, versions] = await Promise.all([
    loadQuestionnaireVersion(database, liveVersionId),
    listQuestionnaireVersions(database, teamId),
  ]);
  if (!liveVersion) {
    notFound();
  }

  const limits = staffContext.activeTeam.wellnessLimits;

  return (
    <WellnessSettingsForm
      key={`${teamId}:${liveVersion.id}`}
      postSessionReminderMinutes={
        staffContext.activeTeam.postSessionReminderMinutes ?? 30
      }
      preSessionReminderMinutes={
        staffContext.activeTeam.preSessionReminderMinutes ?? 120
      }
      questionnaire={{
        liveDraft: versionToDraft(liveVersion),
        liveNumber: liveVersion.number,
        versions: versions.map((version) => ({
          id: version.id,
          number: version.number,
          publishedAt: version.publishedAt.toISOString(),
          isLive: version.isLive,
          preCount: version.preCount,
          postCount: version.postCount,
          entryCount: version.entryCount,
        })),
      }}
      teamId={teamId}
      wellnessLimits={{
        soreness: limits?.soreness ?? null,
        recovery: limits?.recovery ?? null,
        energy: limits?.energy ?? null,
        sleepHours: limits?.sleepHours ?? null,
        sleepQuality: limits?.sleepQuality ?? null,
      }}
    />
  );
}
