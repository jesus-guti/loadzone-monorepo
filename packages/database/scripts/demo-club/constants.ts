/**
 * Marker for the isolated demo club. A club is the demo club only when BOTH the
 * slug and the name match. Teardown refuses anything else.
 */
export const DEMO_CLUB_SLUG = "loadzone-demo";
export const DEMO_CLUB_NAME = "Loadzone Demo";
export const DEMO_TEAM_NAME = "Primer Equipo";
export const DEMO_TEAM_CATEGORY = "Senior — Demo";
export const DEMO_USER_NAME = "Coordinación Demo";
export const DEMO_USER_EMAIL = "demo@loadzone.app";

export const SIGN_IN_URL = "https://app.loadzone.app/sign-in";
export const PLAYER_LINK_BASE = "https://player.loadzone.app";

export const SYSTEM_WELLNESS_CODE = "system-wellness-pre";
export const SYSTEM_RPE_CODE = "system-rpe-post";

export function playerLink(token: string): string {
  return `${PLAYER_LINK_BASE}/${token}`;
}
