import { GAME_CONFIG } from '../config/gameConfig';
import type { CameraState, Elevation, Tile } from '../types/city';

export interface Point2D {
  x: number;
  y: number;
}

export interface GridCoord {
  x: number;
  y: number;
}

export interface VisibleTileRange {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const HALF_W = GAME_CONFIG.tileWidth / 2;
const HALF_H = GAME_CONFIG.tileHeight / 2;
const ELEV_STEP = GAME_CONFIG.elevationStepPx;

/** Converts fractional or integer grid coordinates + elevation to screen pixel coordinates (center of top diamond). */
export function gridToScreen(
  gx: number,
  gy: number,
  elevation: number,
  camera: CameraState,
): Point2D {
  const worldX = (gx - gy) * HALF_W;
  const worldY = (gx + gy) * HALF_H - elevation * ELEV_STEP;
  return {
    x: worldX * camera.zoom + camera.offsetX,
    y: worldY * camera.zoom + camera.offsetY,
  };
}

/** Inverse of gridToScreen for a fixed elevation plane. Returns fractional grid coordinates. */
export function screenToGrid(
  sx: number,
  sy: number,
  elevation: number,
  camera: CameraState,
): GridCoord {
  const worldX = (sx - camera.offsetX) / camera.zoom;
  const worldY = (sy - camera.offsetY) / camera.zoom + elevation * ELEV_STEP;
  return {
    x: (worldX / HALF_W + worldY / HALF_H) / 2,
    y: (worldY / HALF_H - worldX / HALF_W) / 2,
  };
}

/** Returns the nearest integer tile coordinates on the specified elevation plane. */
export function screenToTile(
  sx: number,
  sy: number,
  elevation: number,
  camera: CameraState,
): GridCoord {
  const g = screenToGrid(sx, sy, elevation, camera);
  return {
    x: Math.floor(g.x + 0.5),
    y: Math.floor(g.y + 0.5),
  };
}

/**
 * Picks the visible tile under a screen point, checking higher elevations first
 * so elevated hills accurately occlude lower tiles behind them.
 */
export function pickTileAtScreen(
  sx: number,
  sy: number,
  tiles: Tile[][],
  camera: CameraState,
): Tile | null {
  const size = tiles.length;
  if (size === 0) return null;

  for (let elev = 3; elev >= 0; elev--) {
    const candidate = screenToTile(sx, sy, elev, camera);
    if (candidate.x < 0 || candidate.y < 0 || candidate.x >= size || candidate.y >= size) {
      continue;
    }
    const tile = tiles[candidate.y][candidate.x];
    const effectiveElevation: Elevation = tile.elevation;
    if (effectiveElevation === elev) {
      return tile;
    }
  }

  // Fallback for water/low planes near edges
  const base = screenToTile(sx, sy, 0, camera);
  if (base.x >= 0 && base.y >= 0 && base.x < size && base.y < size) {
    return tiles[base.y][base.x];
  }
  return null;
}

/** Returns a new camera state zoomed toward (screenX, screenY) keeping the anchor point stationary. */
export function zoomAtPoint(
  camera: CameraState,
  screenX: number,
  screenY: number,
  targetZoom: number,
  minZoom: number = GAME_CONFIG.minZoom,
  maxZoom: number = GAME_CONFIG.maxZoom,
): CameraState {
  const clampedZoom = Math.min(maxZoom, Math.max(minZoom, targetZoom));
  if (clampedZoom === camera.zoom) return camera;

  const worldX = (screenX - camera.offsetX) / camera.zoom;
  const worldY = (screenY - camera.offsetY) / camera.zoom;

  return {
    zoom: clampedZoom,
    offsetX: screenX - worldX * clampedZoom,
    offsetY: screenY - worldY * clampedZoom,
  };
}

/** Centers the camera on the given grid coordinate at the requested zoom level. */
export function centerCameraOnGrid(
  gx: number,
  gy: number,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number = GAME_CONFIG.defaultZoom,
  elevation: number = 1,
): CameraState {
  const worldX = (gx - gy) * HALF_W;
  const worldY = (gx + gy) * HALF_H - elevation * ELEV_STEP;
  return {
    zoom,
    offsetX: viewportWidth / 2 - worldX * zoom,
    offsetY: viewportHeight / 2 - worldY * zoom,
  };
}

/** Computes a conservative bounding box of visible grid indices for viewport culling. */
export function getVisibleTileRange(
  gridSize: number,
  camera: CameraState,
  viewportWidth: number,
  viewportHeight: number,
  margin = 3,
): VisibleTileRange {
  const corners: Point2D[] = [
    { x: 0, y: 0 },
    { x: viewportWidth, y: 0 },
    { x: 0, y: viewportHeight },
    { x: viewportWidth, y: viewportHeight },
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  // Check both elevation 0 and 3 so tall tiles at viewport edges are not clipped.
  for (const corner of corners) {
    for (const elev of [0, 3]) {
      const g = screenToGrid(corner.x, corner.y, elev, camera);
      if (g.x < minX) minX = g.x;
      if (g.x > maxX) maxX = g.x;
      if (g.y < minY) minY = g.y;
      if (g.y > maxY) maxY = g.y;
    }
  }

  return {
    minX: Math.max(0, Math.floor(minX) - margin),
    maxX: Math.min(gridSize - 1, Math.ceil(maxX) + margin),
    minY: Math.max(0, Math.floor(minY) - margin),
    maxY: Math.min(gridSize - 1, Math.ceil(maxY) + margin),
  };
}
