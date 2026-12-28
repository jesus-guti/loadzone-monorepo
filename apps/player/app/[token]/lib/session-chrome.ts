/**
 * Bottom clearance for the player session page when a Focus-frame form shows
 * its fixed Guardar bar. Prefer inline `paddingBottom` styles (see helpers) —
 * Tailwind arbitrary `calc(...+env())` utilities were a no-op in the player
 * CSS bundle (computed padding-bottom stayed 0).
 * Sized to clear progress + h-14 CTA + safe-area so the injury report footer
 * trigger stays visible and tappable (JES-80).
 */

export const SESSION_DEFAULT_BOTTOM_PADDING_CLASS = "pb-10";

/** Page bottom clearance when fixed Guardar is on screen. */
export const SESSION_FIXED_SAVE_CLEARANCE_STYLE = {
  paddingBottom: "calc(10rem + env(safe-area-inset-bottom, 0px))",
} as const;

type FixedSaveClearanceArgs = {
  readonly showCelebration: boolean;
  readonly activeTab: string;
  readonly preCompleted: boolean;
  readonly postCompleted: boolean;
  readonly editingPre: boolean;
  readonly editingPost: boolean;
  readonly hasPreTemplate: boolean;
  readonly hasPostTemplate: boolean;
};

/**
 * True when a pre/post Focus form (with fixed Guardar) is on screen.
 */
export function shouldReserveFixedSaveClearance(
  args: FixedSaveClearanceArgs
): boolean {
  if (args.showCelebration) {
    return false;
  }

  if (args.activeTab === "pre") {
    return args.hasPreTemplate && (!args.preCompleted || args.editingPre);
  }

  if (args.activeTab === "post") {
    return args.hasPostTemplate && (!args.postCompleted || args.editingPost);
  }

  return false;
}

export function sessionPageBottomPaddingClass(
  reserveFixedSaveClearance: boolean
): string {
  return reserveFixedSaveClearance ? "" : SESSION_DEFAULT_BOTTOM_PADDING_CLASS;
}

export function sessionPageBottomStyle(
  reserveFixedSaveClearance: boolean
): { readonly paddingBottom: string } | undefined {
  return reserveFixedSaveClearance
    ? SESSION_FIXED_SAVE_CLEARANCE_STYLE
    : undefined;
}
