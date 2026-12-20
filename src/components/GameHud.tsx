import React from 'react';
import { getBiomeDefinition } from '../engine/biomes';
import type { Elevation, RegionState, Tile } from '../types/city';

interface GameHudProps {
  region: RegionState;
  zoom: number;
  hoveredTile: Tile | null;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onBackToSelector: () => void;
}

const ELEVATION_LABELS: Record<Elevation, string> = {
  0: 'Nước sâu',
  1: 'Đất thấp',
  2: 'Đồng bằng',
  3: 'Đồi cao',
};

export const GameHud: React.FC<GameHudProps> = ({
  region,
  zoom,
  hoveredTile,
  onZoomIn,
  onZoomOut,
  onResetView,
  onBackToSelector,
}) => {
  const biome = getBiomeDefinition(region.biome);

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-900/75 px-4 py-2.5 text-white shadow-xl backdrop-blur-md">
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight">{region.name}</span>
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium text-sky-200">
                {biome.name}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-xs">
              <span className="font-semibold text-amber-300">
                {region.budget.toLocaleString('vi-VN')} VNĐ
              </span>
              <span className="text-white/40">|</span>
              <span className="text-sky-100/80">Lưới 48×48</span>
              <span className="text-white/40">|</span>
              <span className="text-sky-100/80">Dân số: {region.population}</span>
            </div>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/20 bg-slate-900/75 p-1.5 text-white shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-base font-bold transition hover:bg-white/15"
            title="Thu nhỏ"
          >
            −
          </button>
          <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-sky-100">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-base font-bold transition hover:bg-white/15"
            title="Phóng to"
          >
            +
          </button>
          <div className="mx-0.5 h-5 w-px bg-white/15" />
          <button
            type="button"
            onClick={onResetView}
            className="cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-white/15"
            title="Căn giữa bản đồ"
          >
            Căn giữa
          </button>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="flex items-end justify-between gap-4">
        {/* Back to Region Selector (Bottom-Left) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToSelector}
            className="cursor-pointer rounded-2xl border border-white/20 bg-slate-900/80 px-4 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur-md transition hover:border-amber-300/60 hover:bg-slate-800/90"
          >
            ← Chọn Bản Đồ
          </button>
          <div className="hidden rounded-2xl border border-white/15 bg-slate-900/60 px-3 py-2 text-[11px] text-sky-100/80 backdrop-blur-md md:block">
            Kéo chuột phải/giữa hoặc WASD/mũi tên để di chuyển · Cuộn chuột để phóng to/thu nhỏ
          </div>
        </div>

        {/* Elevation & Hover Tile Info (Bottom-Right) */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {hoveredTile && (
            <div className="rounded-xl border border-amber-300/35 bg-slate-900/80 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-md">
              <span className="font-mono text-sky-200">
                Ô ({hoveredTile.x}, {hoveredTile.y})
              </span>
              <span className="mx-2 text-white/30">·</span>
              <span className="font-semibold text-amber-300">
                Độ cao {hoveredTile.elevation}: {ELEVATION_LABELS[hoveredTile.elevation]}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-slate-900/70 px-3 py-2 text-[11px] text-sky-100/90 backdrop-blur-md">
            {(
              [
                [0, biome.palette.waterShallow],
                [1, biome.palette.lowLandTop],
                [2, biome.palette.plainsTop],
                [3, biome.palette.hillTop],
              ] as [Elevation, string][]
            ).map(([elev, color]) => (
              <span key={elev} className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm border border-white/30"
                  style={{ backgroundColor: color }}
                />
                <span>
                  {elev} {ELEVATION_LABELS[elev]}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
