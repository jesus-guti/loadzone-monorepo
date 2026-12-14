"use client";

import { StreakCromo } from "@repo/streak-cromo";
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { MicrocycleSheetView } from "@/features/carga/screen";
import { InjuryBodyFigure } from "@/features/injuries/components/injury-body-figure";
import { SIGN_IN_FIXTURE } from "./sign-in-fixture";

/** The scene is laid out on this fixed canvas, then scaled to fit the panel. */
const CANVAS = { width: 640, height: 606 } as const;
/** The real sheet is drawn at this fraction of its size so more of it shows. */
const SHEET_ZOOM = 0.72;
/** First day column shown in the sheet, right after the player names. */
const SHEET_FIRST_DAY = "2026-10-07";
const MIN_SCALE = 0.5;
const MAX_SCALE = 1.2;

/** Card surface: hairline ring, top highlight and a two-step soft shadow. */
const CARD =
  "sign-in-card overflow-hidden rounded-xl border border-border-secondary bg-bg-primary";

function useFitScale(frame: RefObject<HTMLDivElement | null>): number | null {
  const [scale, setScale] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) {
      return;
    }
    const measure = (): void => {
      const { width, height } = element.getBoundingClientRect();
      const fit = Math.min(width / CANVAS.width, height / CANVAS.height);
      setScale(Math.min(MAX_SCALE, Math.max(MIN_SCALE, fit)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [frame]);

  return scale;
}

/**
 * Nudges each layer against the pointer, deeper layers further, so the scene
 * has parallax. The listener lives on the window because the panel is inert
 * and receives no pointer events itself. Skipped under reduced motion.
 */
function useParallax(
  layers: readonly (readonly [RefObject<HTMLElement | null>, number])[]
) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) {
      return;
    }
    let frame = 0;
    let x = 0;
    let y = 0;
    const apply = (): void => {
      frame = 0;
      for (const [ref, depth] of layers) {
        if (ref.current) {
          ref.current.style.transform = `translate3d(${(-x * depth).toFixed(1)}px, ${(-y * depth * 0.7).toFixed(1)}px, 0)`;
        }
      }
    };
    const onMove = (event: PointerEvent): void => {
      x = event.clientX / window.innerWidth - 0.5;
      y = event.clientY / window.innerHeight - 0.5;
      if (frame === 0) {
        frame = window.requestAnimationFrame(apply);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.cancelAnimationFrame(frame);
    };
  }, [layers]);
}

function Layer({
  children,
  className,
  delay,
  floatDelay,
  layerRef,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly delay: number;
  readonly floatDelay: number;
  readonly layerRef: RefObject<HTMLDivElement | null>;
}): ReactElement {
  return (
    <div
      className={`sign-in-layer absolute ${className}`}
      ref={layerRef}
      style={{ ["--sign-in-float-delay" as string]: `${floatDelay}ms` }}
    >
      <div
        className="sign-in-layer-rise"
        style={{ ["--sign-in-delay" as string]: `${delay}ms` }}
      >
        {children}
      </div>
    </div>
  );
}

function InjuryRow({
  title,
  range,
  regions,
  tone,
}: {
  readonly title: string;
  readonly range: string;
  readonly regions: string;
  readonly tone: "open" | "closed";
}): ReactElement {
  return (
    <li className="flex gap-2.5 border-border-secondary/60 border-b py-2.5 last:border-b-0">
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2 shrink-0 rounded-full ${tone === "open" ? "bg-danger" : "bg-text-tertiary"}`}
      />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-sm text-text-primary">{title}</p>
        <p className="text-text-secondary text-xs">{range}</p>
        <p className="text-text-tertiary text-xs">{regions}</p>
      </div>
    </li>
  );
}

function InjuryList({
  title,
  injuries,
  tone,
}: {
  readonly title: string;
  readonly injuries: (typeof SIGN_IN_FIXTURE.injuries)["open"];
  readonly tone: "open" | "closed";
}): ReactElement {
  return (
    <section>
      <h3 className="border-border-secondary/60 border-b pb-1.5 font-semibold text-text-primary text-xs">
        {title}
      </h3>
      <ul>
        {injuries.map((injury) => (
          <InjuryRow
            key={injury.id}
            range={injury.dateRange}
            regions={injury.regionLabels.join(", ")}
            title={injury.cause}
            tone={tone}
          />
        ))}
      </ul>
    </section>
  );
}

function InjuriesCard(): ReactElement {
  const { injuries } = SIGN_IN_FIXTURE;
  const regionIds = injuries.open.flatMap((injury) => injury.regionIds);

  return (
    <div className={`${CARD} flex h-full flex-col`}>
      <div className="flex items-center gap-2.5 border-border-secondary border-b px-4 py-3">
        <div className="min-w-0">
          <p className="font-medium text-[11px] text-text-secondary uppercase tracking-[0.14em]">
            Lesiones
          </p>
          <p className="truncate font-semibold text-sm text-text-primary">
            {injuries.playerName}
          </p>
        </div>
        <span className="shrink-0 self-end rounded-full bg-danger/12 px-2 py-0.5 font-medium text-danger text-xs">
          {injuries.open.length} abiertas
        </span>
      </div>
      <div className="flex min-h-0 flex-1 gap-4 px-4 py-3">
        <div className="flex shrink-0 items-start pt-1 [-webkit-mask-image:radial-gradient(ellipse_80%_78%_at_50%_46%,#000_52%,transparent_82%)] [mask-image:radial-gradient(ellipse_80%_78%_at_50%_46%,#000_52%,transparent_82%)] dark:[filter:invert(1)_hue-rotate(180deg)]">
          <InjuryBodyFigure regionIds={regionIds} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <InjuryList injuries={injuries.open} title="Abiertas" tone="open" />
          <InjuryList
            injuries={injuries.closed}
            title="Historial"
            tone="closed"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Opens the real sheet on a fixed day column. The sheet's own anchoring
 * measures screen rects, which the entrance animation and the stage scale
 * distort, so the framing would differ per run. Layout offsets ignore
 * transforms, so this one is exact.
 */
function frameSheet(root: HTMLElement | null, day: string): void {
  const dayHead = root?.querySelector<HTMLElement>(`[data-carga-day="${day}"]`);
  const nameHead = root?.querySelector<HTMLElement>("[data-carga-name]");
  const scroller = dayHead?.closest("table")?.parentElement;
  if (dayHead && scroller) {
    scroller.scrollLeft = dayHead.offsetLeft - (nameHead?.offsetWidth ?? 0);
  }
}

export function SignInSceneContent(): ReactElement {
  const frame = useRef<HTMLDivElement>(null);
  const sheetLayer = useRef<HTMLDivElement>(null);
  const injuriesLayer = useRef<HTMLDivElement>(null);
  const cromoLayer = useRef<HTMLDivElement>(null);
  const scale = useFitScale(frame);
  const [layers] = useState(
    () =>
      [
        [sheetLayer, 10],
        [injuriesLayer, 18],
        [cromoLayer, 28],
      ] as const
  );
  useParallax(layers);
  useEffect(() => {
    frameSheet(sheetLayer.current, SHEET_FIRST_DAY);
  }, []);

  const stage: CSSProperties = {
    width: CANVAS.width,
    height: CANVAS.height,
    transform: `scale(${scale ?? 1})`,
    visibility: scale === null ? "hidden" : "visible",
  };

  return (
    <div
      className="absolute top-44 right-6 bottom-12 left-12 z-10 flex items-center xl:left-14"
      ref={frame}
    >
      <div className="relative shrink-0 origin-left" style={stage}>
        <Layer
          className="top-0 left-0 h-[330px] w-[600px]"
          delay={120}
          floatDelay={0}
          layerRef={sheetLayer}
        >
          <div className={`${CARD} flex h-full flex-col`}>
            <div
              className="flex origin-top-left flex-col [&_section]:hidden"
              style={{
                width: `${100 / SHEET_ZOOM}%`,
                height: `${100 / SHEET_ZOOM}%`,
                transform: `scale(${SHEET_ZOOM})`,
              }}
            >
              <MicrocycleSheetView
                sheet={SIGN_IN_FIXTURE.sheet}
                today={SIGN_IN_FIXTURE.today}
              />
            </div>
          </div>
        </Layer>
        <Layer
          className="bottom-0 left-0 h-[372px] w-[404px]"
          delay={300}
          floatDelay={-3000}
          layerRef={injuriesLayer}
        >
          <InjuriesCard />
        </Layer>
        <Layer
          className="top-[56px] right-0 w-[272px]"
          delay={480}
          floatDelay={-6000}
          layerRef={cromoLayer}
        >
          <StreakCromo restarted={false} {...SIGN_IN_FIXTURE.cromo} />
        </Layer>
      </div>
    </div>
  );
}
