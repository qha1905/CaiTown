import React, { useEffect, useRef } from 'react';
import { getStructureDefinition } from '../data/catalog';
import { getBiomeDefinition } from '../engine/biomes';
import { screenToGrid } from '../engine/isoProjection';
import { FLOOD_THRESHOLD, SEVERE_FLOOD_THRESHOLD } from '../engine/weather';
import type { CameraState, RegionState, Tile } from '../types/city';

export interface CameraViewportSnapshot {
  camera: CameraState;
  width: number;
  height: number;
}

interface MinimapProps {
  region: RegionState;
  viewportRef: React.RefObject<CameraViewportSnapshot>;
  onNavigate: (gx: number, gy: number) => void;
  sizePx?: number;
}

function getTileBaseColor(tile: Tile, region: RegionState): string {
  const biome = getBiomeDefinition(region.biome);
  if (tile.elevation === 0) {
    return tile.surface === 'deep_water'
      ? biome.palette.waterDeep
      : biome.palette.waterShallow;
  }
  if (tile.elevation === 1) return biome.palette.lowLandTop;
  if (tile.elevation === 2) return biome.palette.plainsTop;
  return biome.palette.hillTop;
}

function getStructureMinimapColor(defId: string, damaged?: boolean): string {
  if (damaged) return '#f59e0b';
  const def = getStructureDefinition(defId);
  if (!def) return '#f97316';
  switch (def.category) {
    case 'utility':
      return '#facc15';
    case 'service':
      return '#38bdf8';
    case 'landmark':
      return '#f43f5e';
    default:
      return '#fb923c';
  }
}

export const Minimap: React.FC<MinimapProps> = ({
  region,
  viewportRef,
  onNavigate,
  sizePx = 148,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const regionRef = useRef(region);
  regionRef.current = region;

  // Rebuild cached map layer whenever region data changes
  useEffect(() => {
    const gridSize = region.tiles.length;
    if (gridSize === 0) return;

    let offscreen = offscreenRef.current;
    if (!offscreen) {
      offscreen = document.createElement('canvas');
      offscreenRef.current = offscreen;
    }
    if (offscreen.width !== sizePx || offscreen.height !== sizePx) {
      offscreen.width = sizePx;
      offscreen.height = sizePx;
    }
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    const cell = sizePx / gridSize;
    const cellCeil = Math.ceil(cell);

    for (let y = 0; y < gridSize; y++) {
      const row = region.tiles[y];
      for (let x = 0; x < gridSize; x++) {
        const tile = row[x];
        const px = Math.floor(x * cell);
        const py = Math.floor(y * cell);

        // 1. Base terrain
        ctx.fillStyle = getTileBaseColor(tile, region);
        ctx.fillRect(px, py, cellCeil, cellCeil);

        // 2. Flooded zones
        if (tile.elevation > 0 && tile.waterAccumulation >= FLOOD_THRESHOLD) {
          ctx.fillStyle =
            tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
              ? 'rgba(14, 165, 233, 0.9)'
              : 'rgba(56, 189, 248, 0.68)';
          ctx.fillRect(px, py, cellCeil, cellCeil);
        }

        // 3. Zoned empty land
        if (tile.zone && !tile.structureAnchor && !tile.road) {
          ctx.fillStyle =
            tile.zone === 'residential'
              ? 'rgba(74, 222, 128, 0.7)'
              : tile.zone === 'commercial'
                ? 'rgba(96, 165, 250, 0.75)'
                : 'rgba(251, 191, 36, 0.75)';
          ctx.fillRect(px, py, cellCeil, cellCeil);
        }

        // 4. Embankment rim
        if (tile.embankment) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(px, py, cellCeil, cellCeil);
        }

        // 5. Roads & bridges
        if (tile.road) {
          ctx.fillStyle = tile.elevation === 0 ? '#e2e8f0' : '#475569';
          ctx.fillRect(px, py, cellCeil, cellCeil);
        }
      }
    }

    // 6. Structures drawn crisp on top
    for (const s of Object.values(region.structures ?? {})) {
      ctx.fillStyle = getStructureMinimapColor(s.defId, s.damaged);
      ctx.fillRect(
        Math.floor(s.originX * cell),
        Math.floor(s.originY * cell),
        Math.max(2, Math.ceil(s.width * cell)),
        Math.max(2, Math.ceil(s.height * cell)),
      );
    }
  }, [region, sizePx]);

  // Draw offscreen map + real-time isometric camera viewport polygon each frame
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const offscreen = offscreenRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && offscreen && ctx) {
        ctx.clearRect(0, 0, sizePx, sizePx);
        ctx.drawImage(offscreen, 0, 0, sizePx, sizePx);

        const snap = viewportRef.current;
        const gridSize = regionRef.current.tiles.length;
        if (snap && gridSize > 0 && snap.width > 0 && snap.height > 0) {
          const corners = [
            screenToGrid(0, 0, 1.2, snap.camera),
            screenToGrid(snap.width, 0, 1.2, snap.camera),
            screenToGrid(snap.width, snap.height, 1.2, snap.camera),
            screenToGrid(0, snap.height, 1.2, snap.camera),
          ];
          const toMini = (gx: number, gy: number) => ({
            x: (gx / gridSize) * sizePx,
            y: (gy / gridSize) * sizePx,
          });

          ctx.save();
          ctx.beginPath();
          const p0 = toMini(corners[0].x, corners[0].y);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < corners.length; i++) {
            const p = toMini(corners[i].x, corners[i].y);
            ctx.lineTo(p.x, p.y);
          }
          ctx.closePath();
          ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [sizePx, viewportRef]);

  const navigateFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const gridSize = region.tiles.length;
    if (gridSize === 0 || rect.width === 0 || rect.height === 0) return;

    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const gx = u * (gridSize - 1);
    const gy = v * (gridSize - 1);
    onNavigate(gx, gy);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    navigateFromEvent(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    e.preventDefault();
    navigateFromEvent(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/25 bg-slate-950/85 p-1.5 shadow-2xl backdrop-blur-md"
      title="Bấm hoặc kéo trên Minimap để di chuyển camera tức thì"
    >
      <div className="relative overflow-hidden rounded-xl border border-white/15">
        <canvas
          ref={canvasRef}
          width={sizePx}
          height={sizePx}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block cursor-pointer touch-none"
          style={{ width: sizePx, height: sizePx }}
        />
        <span className="pointer-events-none absolute top-1 left-1.5 rounded bg-slate-950/70 px-1 py-0.5 text-[9px] font-bold tracking-wide text-sky-100/90">
          BẢN ĐỒ
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between px-1 text-[9px] text-sky-100/70">
        <span className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-400" />
          Đường
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-orange-400" />
          CT
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
          Ngập
        </span>
      </div>
    </div>
  );
};
