import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { GAME_CONFIG } from '../config/gameConfig';
import {
  centerCameraOnGrid,
  pickTileAtScreen,
  zoomAtPoint,
} from '../engine/isoProjection';
import { renderTerrain } from '../renderer/terrainRenderer';
import type { CameraState, RegionState, Tile } from '../types/city';

export interface GameCanvasHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
}

interface GameCanvasProps {
  region: RegionState;
  onZoomChange: (zoom: number) => void;
  onHoverTileChange: (tile: Tile | null) => void;
}

export const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(
  ({ region, onZoomChange, onHoverTileChange }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const cameraRef = useRef<CameraState>({ offsetX: 0, offsetY: 0, zoom: GAME_CONFIG.defaultZoom });
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1280, height: 720 });
    const hoveredRef = useRef<Tile | null>(null);
    const keysRef = useRef<Set<string>>(new Set());
    const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
      active: false,
      lastX: 0,
      lastY: 0,
    });
    const regionRef = useRef<RegionState>(region);
    regionRef.current = region;

    const applyZoomChange = (nextCamera: CameraState) => {
      const prevZoom = cameraRef.current.zoom;
      cameraRef.current = nextCamera;
      if (Math.abs(nextCamera.zoom - prevZoom) > 0.001) {
        onZoomChange(nextCamera.zoom);
      }
    };

    const centerOnMap = () => {
      const { width, height } = sizeRef.current;
      const mid = (regionRef.current.tiles.length - 1) / 2;
      const centered = centerCameraOnGrid(
        mid,
        mid,
        width,
        height,
        GAME_CONFIG.defaultZoom,
        1.5,
      );
      cameraRef.current = centered;
      onZoomChange(centered.zoom);
    };

    useImperativeHandle(ref, () => ({
      zoomIn: () => {
        const { width, height } = sizeRef.current;
        applyZoomChange(zoomAtPoint(cameraRef.current, width / 2, height / 2, cameraRef.current.zoom * 1.2));
      },
      zoomOut: () => {
        const { width, height } = sizeRef.current;
        applyZoomChange(zoomAtPoint(cameraRef.current, width / 2, height / 2, cameraRef.current.zoom / 1.2));
      },
      resetView: centerOnMap,
    }));

    // Re-center whenever the active region changes.
    useEffect(() => {
      centerOnMap();
      hoveredRef.current = null;
      onHoverTileChange(null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [region.id]);

    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const resize = () => {
        const rect = container.getBoundingClientRect();
        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const prevW = sizeRef.current.width;
        const prevH = sizeRef.current.height;
        sizeRef.current = { width, height };

        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (cameraRef.current.offsetX === 0 && cameraRef.current.offsetY === 0) {
          centerOnMap();
        } else {
          // Keep current center anchored on window resize.
          cameraRef.current = {
            ...cameraRef.current,
            offsetX: cameraRef.current.offsetX + (width - prevW) / 2,
            offsetY: cameraRef.current.offsetY + (height - prevH) / 2,
          };
        }
      };

      const observer = new ResizeObserver(resize);
      observer.observe(container);
      resize();

      // Keyboard WASD / Arrow panning
      const onKeyDown = (e: KeyboardEvent) => {
        const key = e.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
          keysRef.current.add(key);
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        keysRef.current.delete(e.key.toLowerCase());
      };
      const onBlur = () => {
        keysRef.current.clear();
        dragRef.current.active = false;
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);

      let rafId = 0;
      let lastTime = performance.now();

      const frame = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const keys = keysRef.current;
        if (keys.size > 0) {
          let dx = 0;
          let dy = 0;
          if (keys.has('w') || keys.has('arrowup')) dy += 1;
          if (keys.has('s') || keys.has('arrowdown')) dy -= 1;
          if (keys.has('a') || keys.has('arrowleft')) dx += 1;
          if (keys.has('d') || keys.has('arrowright')) dx -= 1;
          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            const speed = GAME_CONFIG.panSpeedPx * dt;
            cameraRef.current = {
              ...cameraRef.current,
              offsetX: cameraRef.current.offsetX + (dx / len) * speed,
              offsetY: cameraRef.current.offsetY + (dy / len) * speed,
            };
          }
        }

        const { width, height } = sizeRef.current;
        renderTerrain(ctx, width, height, regionRef.current, cameraRef.current, {
          timeSec: now / 1000,
          hoveredTile: hoveredRef.current ? { x: hoveredRef.current.x, y: hoveredRef.current.y } : null,
        });

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const updateHoverFromPointer = (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const tile = pickTileAtScreen(sx, sy, regionRef.current.tiles, cameraRef.current);
      const prev = hoveredRef.current;
      if (tile?.x !== prev?.x || tile?.y !== prev?.y) {
        hoveredRef.current = tile;
        onHoverTileChange(tile);
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      // Right-click (2), middle-click (1), or touch pan (left on touch)
      if (e.button === 1 || e.button === 2 || e.pointerType === 'touch') {
        e.preventDefault();
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        cameraRef.current = {
          ...cameraRef.current,
          offsetX: cameraRef.current.offsetX + dx,
          offsetY: cameraRef.current.offsetY + dy,
        };
      }
      updateHoverFromPointer(e.clientX, e.clientY);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }
    };

    const handlePointerLeave = () => {
      if (hoveredRef.current !== null) {
        hoveredRef.current = null;
        onHoverTileChange(null);
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      applyZoomChange(zoomAtPoint(cameraRef.current, sx, sy, cameraRef.current.zoom * factor));
    };

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onWheel={handleWheel}
          className="block h-full w-full cursor-crosshair touch-none"
        />
      </div>
    );
  },
);

GameCanvas.displayName = 'GameCanvas';
