import {
  BODY_MAP_PUBLIC_ASSET_PATHS,
  type BodyRegionCatalogId,
  bodyRegionById,
  bodyRegionCatalog,
} from "@repo/database/body-region-catalog";
import Image from "next/image";

type InjuryBodyFigureProperties = {
  readonly regionIds: readonly BodyRegionCatalogId[];
};

/**
 * Read-only body silhouette that marks the injured zones. Same asset and
 * hotspot catalog as `BodyMap` and the player profile panel.
 */
export function InjuryBodyFigure({
  regionIds,
}: InjuryBodyFigureProperties): React.JSX.Element {
  const regions = regionIds.flatMap((id) => bodyRegionById.get(id) ?? []);
  const backCount = regions.filter((region) => region.view === "back").length;
  const view = backCount > regions.length - backCount ? "back" : "front";
  const marked = regions.filter((region) => region.view === view);

  return (
    <div
      className="relative w-24 shrink-0 sm:w-28"
      style={{
        aspectRatio: `${bodyRegionCatalog.assets.width} / ${bodyRegionCatalog.assets.height}`,
      }}
    >
      <Image
        alt={view === "front" ? "Silueta frente" : "Silueta espalda"}
        className="pointer-events-none select-none object-contain"
        draggable={false}
        fill
        sizes="112px"
        src={BODY_MAP_PUBLIC_ASSET_PATHS[view]}
      />
      {marked.map((region) => (
        <span
          className="-translate-x-1/2 -translate-y-1/2 absolute rounded-full border-2 border-danger bg-danger/35"
          key={region.id}
          style={{
            left: `${region.hotspot.cx}%`,
            top: `${region.hotspot.cy}%`,
            width: `${region.hotspot.r * 2}%`,
            aspectRatio: "1",
          }}
        />
      ))}
    </div>
  );
}
