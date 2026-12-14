import type { ReactElement } from "react";

/** All data below is invented. No real people, clubs or photos. */
type ScenePlayer = {
  readonly initials: string;
  readonly name: string;
  readonly detail: string;
};

const SCENE = {
  headline: "La carga, los minutos y el wellness de tu equipo, en un sitio",
  club: "CD Ejemplo",
  // 4-3-3, attack first (top of the pitch).
  lines: [
    [
      { initials: "IM", name: "Iker", detail: "78'" },
      { initials: "DS", name: "Dani", detail: "90'" },
      { initials: "LP", name: "Leo", detail: "64'" },
    ],
    [
      { initials: "AR", name: "Álex", detail: "90'" },
      { initials: "MB", name: "Marc", detail: "90'" },
      { initials: "NG", name: "Nico", detail: "72'" },
    ],
    [
      { initials: "JT", name: "Jon", detail: "90'" },
      { initials: "SC", name: "Sergio", detail: "90'" },
      { initials: "OV", name: "Oriol", detail: "90'" },
      { initials: "PH", name: "Pau", detail: "85'" },
    ],
    [{ initials: "RG", name: "Rubén", detail: "90'" }],
  ] satisfies readonly (readonly ScenePlayer[])[],
  cromo: {
    name: "Hugo Serra",
    position: "Mediocentro",
    shirt: 8,
    streak: "12 días de racha",
  },
  load: {
    title: "Carga semanal",
    subtitle: "Microciclo 14",
    ratioLabel: "Agudo/crónico",
    ratio: "1,08",
    status: "En rango",
    // Daily load, Monday to Sunday (arbitrary units). Match day is index 5.
    days: [
      { day: "L", value: 62 },
      { day: "M", value: 84 },
      { day: "X", value: 70 },
      { day: "J", value: 48 },
      { day: "V", value: 30 },
      { day: "S", value: 100 },
      { day: "D", value: 18 },
    ],
    matchIndex: 5,
  },
} as const;

function PitchMarkings(): ReactElement {
  const pen = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.25,
    vectorEffect: "non-scaling-stroke" as const,
  };
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full text-text-primary/40"
      preserveAspectRatio="none"
      viewBox="0 0 68 105"
    >
      <rect height="103" width="66" x="1" y="1" {...pen} />
      <line x1="1" x2="67" y1="52.5" y2="52.5" {...pen} />
      <circle cx="34" cy="52.5" r="9.15" {...pen} />
      <circle cx="34" cy="52.5" fill="currentColor" r="0.6" />
      <rect height="16.5" width="40.3" x="13.85" y="1" {...pen} />
      <rect height="16.5" width="40.3" x="13.85" y="87.5" {...pen} />
      <rect height="5.5" width="18.3" x="24.85" y="1" {...pen} />
      <rect height="5.5" width="18.3" x="24.85" y="98.5" {...pen} />
    </svg>
  );
}

function Bubble({ player }: { readonly player: ScenePlayer }): ReactElement {
  return (
    <span className="flex min-w-0 flex-1 flex-col items-center gap-1">
      <span className="flex size-11 items-center justify-center rounded-full border border-border-secondary bg-bg-primary font-semibold text-text-primary text-xs">
        {player.initials}
      </span>
      <span className="max-w-full truncate rounded-sm bg-bg-primary/90 px-1 font-medium text-text-primary text-xs">
        {player.name}
      </span>
      <span className="rounded-sm bg-bg-primary/90 px-1 text-text-secondary text-xs tabular-nums">
        {player.detail}
      </span>
    </span>
  );
}

function Pitch(): ReactElement {
  return (
    <div className="-rotate-3 absolute top-[26%] left-[7%] aspect-[68/92] w-[22rem] overflow-hidden rounded-md border border-border-secondary bg-[color-mix(in_oklch,var(--brand)_34%,var(--bg-secondary))] shadow-xl">
      <PitchMarkings />
      <div className="absolute inset-0 flex flex-col justify-between px-2 py-4">
        {SCENE.lines.map((line) => (
          <div className="flex w-full" key={line[0].initials}>
            {line.map((player) => (
              <Bubble key={player.initials} player={player} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Cromo(): ReactElement {
  const { cromo } = SCENE;
  return (
    <div className="absolute top-[24%] right-[7%] w-44 rotate-3 rounded-xl bg-[linear-gradient(165deg,color-mix(in_oklch,var(--brand)_70%,white),color-mix(in_oklch,var(--brand)_75%,black))] p-2.5 text-brand-foreground shadow-2xl">
      <div className="flex flex-col gap-2.5 rounded-lg bg-[color-mix(in_oklch,var(--brand)_68%,black)] p-2">
        <div className="relative flex aspect-[5/5] items-end justify-center overflow-hidden rounded-t-[50%] rounded-b-sm bg-[color-mix(in_oklch,var(--brand)_52%,black)]">
          <span className="-left-1 absolute bottom-1 font-black text-[4.5rem] text-white/85 tabular-nums leading-[0.72] tracking-[-0.07em]">
            {cromo.shirt}
          </span>
          <span className="mb-4 flex size-16 items-center justify-center rounded-full bg-white/15 font-semibold text-lg">
            HS
          </span>
        </div>
        <div className="px-0.5">
          <p className="font-bold text-xl leading-tight tracking-[-0.02em]">
            {cromo.name}
          </p>
          <p className="font-semibold text-[0.65rem] uppercase tracking-[0.18em] opacity-70">
            {cromo.position}
          </p>
        </div>
        <div className="flex w-fit items-stretch overflow-hidden rounded-[4px] border border-current font-bold text-[0.5rem] uppercase tracking-[0.08em] opacity-85">
          <span className="px-1.5 py-1">LOADZONE</span>
          <span className="w-3 border-current border-x bg-[repeating-linear-gradient(-45deg,transparent,transparent_1px,currentColor_1px,currentColor_2px)]" />
          <span className="whitespace-nowrap px-1.5 py-1 normal-case tracking-normal">
            {cromo.streak}
          </span>
        </div>
      </div>
    </div>
  );
}

function LoadCard(): ReactElement {
  const { load } = SCENE;
  return (
    <div className="-rotate-2 absolute right-[4%] bottom-10 w-60 rounded-xl border border-border-secondary bg-bg-primary p-4 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium text-[11px] text-text-secondary uppercase tracking-[0.16em]">
            {load.title}
          </p>
          <p className="mt-1 font-medium text-sm text-text-primary">
            {load.subtitle}
          </p>
        </div>
        <span className="rounded-full bg-brand/15 px-2 py-0.5 font-medium text-text-brand text-xs">
          {load.status}
        </span>
      </div>
      <div className="mt-4 flex h-20 items-end gap-1.5">
        {load.days.map((entry, index) => (
          <div
            className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            key={entry.day}
          >
            <span
              className={
                index === load.matchIndex
                  ? "w-full rounded-sm bg-brand"
                  : "w-full rounded-sm bg-brand/35"
              }
              style={{ height: `${(entry.value / 100) * 56}px` }}
            />
            <span className="text-[10px] text-text-secondary">{entry.day}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-baseline justify-between border-border-secondary border-t pt-3">
        <span className="text-text-secondary text-xs">{load.ratioLabel}</span>
        <span className="font-semibold text-lg text-text-primary tabular-nums">
          {load.ratio}
        </span>
      </div>
    </div>
  );
}

export function SignInCollage(): ReactElement {
  return (
    <div
      aria-hidden="true"
      className="relative hidden h-full min-h-dvh overflow-hidden border-border-secondary border-r bg-bg-secondary lg:block"
    >
      <div className="absolute top-14 left-14 max-w-lg">
        <p className="font-medium text-[11px] text-text-brand uppercase tracking-[0.16em]">
          {SCENE.club}
        </p>
        <p className="mt-3 text-balance font-semibold text-3xl text-text-primary leading-[1.1] tracking-[-0.02em]">
          {SCENE.headline}
        </p>
      </div>
      <Pitch />
      <Cromo />
      <LoadCard />
    </div>
  );
}
