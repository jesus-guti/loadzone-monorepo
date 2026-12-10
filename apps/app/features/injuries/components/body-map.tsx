"use client";

import { XIcon } from "@phosphor-icons/react";
import {
  BODY_MAP_PUBLIC_ASSET_PATHS,
  type BodyMapView,
  type BodyRegionCatalogId,
  bodyRegionCatalog,
} from "@repo/database/body-region-catalog";
import { cn } from "@repo/design-system/lib/utils";
import Image from "next/image";

type BodyMapProperties = {
  readonly selectedIds: ReadonlySet<BodyRegionCatalogId>;
  readonly onToggle: (id: BodyRegionCatalogId) => void;
  readonly onRemove: (id: BodyRegionCatalogId) => void;
  readonly view: BodyMapView;
  readonly onViewChange: (view: BodyMapView) => void;
  readonly showError?: boolean;
};

export function BodyMap({
  selectedIds,
  onToggle,
  onRemove,
  view,
  onViewChange,
  showError = false,
}: BodyMapProperties) {
  const regions = bodyRegionCatalog.regions.filter(
    (region) => region.view === view
  );
  const assetSrc =
    view === "front"
      ? BODY_MAP_PUBLIC_ASSET_PATHS.front
      : BODY_MAP_PUBLIC_ASSET_PATHS.back;

  return (
    <div className="space-y-3">
      <div
        aria-label="Vista del cuerpo"
        className="inline-flex rounded-md border border-border-secondary p-0.5"
        role="tablist"
      >
        <button
          aria-selected={view === "front"}
          className={cn(
            "min-h-9 rounded-sm px-3 text-sm font-medium transition-colors",
            view === "front"
              ? "bg-bg-secondary text-text-primary"
              : "text-text-secondary hover:text-text-primary"
          )}
          onClick={() => onViewChange("front")}
          role="tab"
          type="button"
        >
          Frente
        </button>
        <button
          aria-selected={view === "back"}
          className={cn(
            "min-h-9 rounded-sm px-3 text-sm font-medium transition-colors",
            view === "back"
              ? "bg-bg-secondary text-text-primary"
              : "text-text-secondary hover:text-text-primary"
          )}
          onClick={() => onViewChange("back")}
          role="tab"
          type="button"
        >
          Espalda
        </button>
      </div>

      <div
        className="relative mx-auto w-full max-w-sm self-start overflow-hidden rounded-md border border-border-secondary bg-bg-secondary"
        style={{
          aspectRatio: `${bodyRegionCatalog.assets.width} / ${bodyRegionCatalog.assets.height}`,
        }}
      >
        <Image
          alt={
            view === "front" ? "Mapa corporal frente" : "Mapa corporal espalda"
          }
          className="pointer-events-none select-none object-contain"
          draggable={false}
          fill
          priority
          sizes="(max-width: 384px) 100vw, 384px"
          src={assetSrc}
        />
        <div className="absolute inset-0">
          {regions.map((region) => {
            const selected = selectedIds.has(region.id);
            const diameter = region.hotspot.r * 2;
            return (
              <button
                aria-label={region.labelEs}
                aria-pressed={selected}
                className={cn(
                  "absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors",
                  selected
                    ? "border-brand bg-brand/35"
                    : "border-transparent bg-brand/10 hover:bg-brand/20"
                )}
                key={region.id}
                onClick={() => onToggle(region.id)}
                style={{
                  left: `${region.hotspot.cx}%`,
                  top: `${region.hotspot.cy}%`,
                  width: `${diameter}%`,
                  aspectRatio: "1",
                }}
                title={region.labelEs}
                type="button"
              />
            );
          })}
        </div>
      </div>

      <div aria-live="polite" className="flex flex-wrap gap-1.5">
        {selectedIds.size === 0 ? (
          <span className="text-sm text-text-tertiary">
            Ninguna zona seleccionada
          </span>
        ) : (
          bodyRegionCatalog.regions
            .filter((region) => selectedIds.has(region.id))
            .map((region) => (
              <span
                className="inline-flex items-center gap-1 rounded-md border border-border-secondary bg-bg-secondary px-2 py-0.5 text-xs text-text-primary"
                key={region.id}
              >
                {region.labelEs}
                <button
                  aria-label={`Quitar ${region.labelEs}`}
                  className="rounded-sm text-text-secondary hover:text-text-primary"
                  onClick={() => onRemove(region.id)}
                  type="button"
                >
                  <XIcon className="size-3" weight="bold" />
                </button>
              </span>
            ))
        )}
      </div>

      {showError ? (
        <p className="text-sm text-danger" role="alert">
          Selecciona al menos una zona
        </p>
      ) : null}
    </div>
  );
}
