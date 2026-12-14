import {
  CheckCircleIcon,
  ShieldWarningIcon,
  WarningIcon,
} from "@phosphor-icons/react/ssr";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@repo/design-system/components/avatar";
import { Badge } from "@repo/design-system/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/design-system/components/card";
import { StreakFireIcon } from "@repo/design-system/components/streak-fire-icon";
import { STREAK_FIRE_TONE } from "@repo/design-system/lib/streak-fire-tones";
import Link from "next/link";
import { nameInitials } from "@/lib/name-initials";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";
import type { WellnessLimits } from "@/lib/wellness-limits";
import {
  getDailyPlayerState,
  getInjuryLabel,
  getLatestEntry,
  getWellnessAlerts,
} from "./team-wellness-workspace.utils";
import {
  EnergyScale,
  RecoveryScale,
  RpeScale,
  SorenessScale,
} from "./wellness-scales";

type TeamWellnessPlayerCardProperties = {
  readonly player: TeamWellnessPlayer;
  readonly wellnessLimits?: WellnessLimits | null;
};

export function TeamWellnessPlayerCard({
  player,
  wellnessLimits,
}: TeamWellnessPlayerCardProperties) {
  const entry = getLatestEntry(player);
  const state = getDailyPlayerState(player, wellnessLimits);
  const injuryLabel = getInjuryLabel(player.status);
  const hasPhysio = Boolean(entry?.physioAlert);
  const showAvatarBadge = state === "ALERT" || Boolean(injuryLabel);
  const wellnessAlerts = getWellnessAlerts(entry, wellnessLimits);
  const hasEntryMetrics = Boolean(
    entry &&
      (entry.recovery !== null ||
        entry.energy !== null ||
        entry.soreness !== null ||
        entry.rpe !== null)
  );
  const avatarBadgeIcon = injuryLabel ? (
    <ShieldWarningIcon className="size-3 text-premium" />
  ) : (
    <WarningIcon className="size-3 text-danger" />
  );

  return (
    <Link
      className="block h-full outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary"
      href={`/players/${player.id}`}
    >
      <Card className="flex h-full flex-col gap-3 rounded-none border-0 bg-bg-tertiary p-4 shadow-none ring-0">
        <CardHeader className="flex flex-col items-start gap-2 rounded-none px-0 pb-0">
          <div className="relative shrink-0">
            <Avatar className="size-16 border border-border-tertiary">
              {player.imageUrl ? (
                <AvatarImage
                  alt={player.name}
                  className="object-cover"
                  src={player.imageUrl}
                />
              ) : null}
              <AvatarFallback className="bg-bg-secondary font-semibold text-base text-text-primary">
                {nameInitials(player.name)}
              </AvatarFallback>
            </Avatar>
            {showAvatarBadge ? (
              <span className="glass-surface -bottom-1 -right-1 absolute flex size-5 items-center justify-center rounded-full">
                {avatarBadgeIcon}
              </span>
            ) : null}
          </div>
          <div className="w-full min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-1.5 truncate text-base text-text-primary">
              <span className="truncate">{player.name}</span>
              {state === "COMPLETED" && !injuryLabel ? (
                <CheckCircleIcon className="size-4 shrink-0 text-brand" />
              ) : null}
            </CardTitle>
            {player.currentStreak > 0 ? (
              <span className="flex items-center gap-1 font-medium text-text-secondary text-xs">
                <StreakFireIcon
                  backColor={STREAK_FIRE_TONE.back}
                  className="size-3"
                  frontColor={STREAK_FIRE_TONE.front}
                />
                {player.currentStreak}
              </span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 px-0 pb-0">
          {state === "ALERT" ||
          state === "NOT_COMPLETED" ||
          state === "EXEMPTED" ||
          injuryLabel ? (
            <div className="flex flex-wrap items-center gap-2">
              {hasPhysio ? (
                <Badge className="rounded-md" variant="destructive">
                  Fisio
                </Badge>
              ) : null}
              {wellnessAlerts.map((alert) => (
                <Badge
                  className={
                    alert.careRelevant
                      ? "rounded-md"
                      : "rounded-md border-border-secondary text-text-secondary"
                  }
                  key={alert.metric}
                  variant={alert.careRelevant ? "destructive" : "outline"}
                >
                  {alert.label}
                </Badge>
              ))}
              {state === "NOT_COMPLETED" ? (
                <Badge
                  className="rounded-md bg-bg-secondary text-text-secondary"
                  variant="secondary"
                >
                  Pendiente
                </Badge>
              ) : null}
              {state === "EXEMPTED" ? (
                <Badge
                  className="rounded-md border-border-secondary text-text-secondary"
                  variant="outline"
                >
                  Exento
                </Badge>
              ) : null}
              {injuryLabel ? (
                <Badge
                  className="rounded-md border-premium/40 text-premium"
                  variant="outline"
                >
                  {injuryLabel}
                </Badge>
              ) : null}
            </div>
          ) : null}

          {hasEntryMetrics ? (
            <div className="space-y-2">
              <div className="space-y-1">
                <p className="text-text-tertiary text-xs">Recuperación</p>
                <RecoveryScale
                  alertAtOrBelow={wellnessLimits?.recovery ?? null}
                  size="md"
                  value={entry?.recovery ?? null}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <p className="text-text-tertiary text-xs">Energía</p>
                  <EnergyScale
                    alertAtOrBelow={wellnessLimits?.energy ?? null}
                    size="md"
                    value={entry?.energy ?? null}
                  />
                </div>
                <div className="space-y-1">
                  <p className="text-text-tertiary text-xs">Agujetas</p>
                  <SorenessScale
                    alertAtOrAbove={wellnessLimits?.soreness ?? null}
                    size="md"
                    value={entry?.soreness ?? null}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <p className="text-text-tertiary text-xs">RPE</p>
                  <RpeScale size="md" value={entry?.rpe ?? null} />
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-text-tertiary">
              Sin registro de wellness hoy.
            </p>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}
