import { cromoInstrument } from "@repo/streak-cromo/fonts";
import type { ReactElement } from "react";
import "./sign-in-collage.css";
import { SIGN_IN_FIXTURE } from "./sign-in-fixture";
import { SignInScene } from "./sign-in-scene";

const PEN = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  vectorEffect: "non-scaling-stroke" as const,
};

/**
 * A fragment of a real pitch at large scale: halfway line, centre circle and
 * the penalty areas above and below it. Cropped on purpose.
 */
function PitchLines(): ReactElement {
  return (
    <svg
      aria-hidden="true"
      className="sign-in-pitch"
      focusable="false"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 720 900"
    >
      <line x1="-20" x2="740" y1="470" y2="470" {...PEN} />
      <circle cx="500" cy="470" r="170" {...PEN} />
      <circle cx="500" cy="470" fill="currentColor" r="3" />
      <path d="M125 -20 V164 H 875" {...PEN} />
      <path d="M364 164 A170 170 0 0 0 636 164" {...PEN} />
      <path d="M125 920 V776 H875" {...PEN} />
      <path d="M364 776 A170 170 0 0 1 636 776" {...PEN} />
    </svg>
  );
}

/**
 * Decorative product scene beside the sign-in form. The scene embeds the
 * app's real cromo, injury figure and load sheet fed with the invented data in
 * `sign-in-fixture.ts`. The whole panel is hidden from assistive tech and
 * `inert`, so its buttons never enter the tab order and the form keeps focus.
 */
export function SignInCollage(): ReactElement {
  return (
    <div
      aria-hidden="true"
      className={`sign-in-panel hidden border-border-secondary border-r lg:sticky lg:top-0 lg:block lg:h-dvh lg:self-start ${cromoInstrument.variable}`}
      inert
    >
      <PitchLines />
      <div className="sign-in-spot" />
      <div className="sign-in-grain" />
      <div
        className="sign-in-headline absolute top-12 left-12 z-10 max-w-md xl:left-14"
        style={{ ["--sign-in-delay" as string]: "60ms" }}
      >
        <p className="font-medium text-[11px] text-text-brand uppercase tracking-[0.18em]">
          Para cuerpos técnicos
        </p>
        <p className="mt-3 text-balance font-semibold text-[2rem] text-text-primary leading-[1.08] tracking-[-0.025em]">
          Tu plantilla, en{" "}
          <span className="font-[family-name:var(--font-cromo-instrument)] font-normal text-[1.14em] text-text-brand italic tracking-[-0.01em]">
            una sola vista
          </span>
        </p>
        <p className="mt-3 max-w-sm text-pretty text-sm text-text-secondary leading-relaxed">
          Carga, lesiones y bienestar del equipo. Sin hojas de cálculo.
        </p>
      </div>
      <SignInScene />
      <p className="absolute bottom-5 left-12 z-10 text-[11px] text-text-tertiary xl:left-14">
        Datos de ejemplo · {SIGN_IN_FIXTURE.club}
      </p>
    </div>
  );
}
