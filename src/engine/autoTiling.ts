import type { Tile } from '../types/city';

/** Orthogonal direction flags for 4-neighbor bitmask auto-tiling. */
export const DIR_N = 1; // y - 1 (top-right edge in isometric view)
export const DIR_E = 2; // x + 1 (bottom-right edge in isometric view)
export const DIR_S = 4; // y + 1 (bottom-left edge in isometric view)
export const DIR_W = 8; // x - 1 (top-left edge in isometric view)

export type RoadShape =
  | 'isolated'
  | 'dead_end'
  | 'straight_ns'
  | 'straight_ew'
  | 'corner'
  | 'tee'
  | 'cross';

export function isInBounds(tiles: Tile[][], x: number, y: number): boolean {
  return y >= 0 && y < tiles.length && x >= 0 && x < tiles[y].length;
}

/** Returns a 4-bit mask (N=1, E=2, S=4, W=8) of orthogonally adjacent Road tiles. */
export function getRoadBitmask(tiles: Tile[][], x: number, y: number): number {
  let mask = 0;
  if (isInBounds(tiles, x, y - 1) && tiles[y - 1][x].road) mask |= DIR_N;
  if (isInBounds(tiles, x + 1, y) && tiles[y][x + 1].road) mask |= DIR_E;
  if (isInBounds(tiles, x, y + 1) && tiles[y + 1][x].road) mask |= DIR_S;
  if (isInBounds(tiles, x - 1, y) && tiles[y][x - 1].road) mask |= DIR_W;
  return mask;
}

/** Classifies a 4-bit neighbor mask into its semantic road shape. */
export function getRoadShape(mask: number): RoadShape {
  const n = (mask & DIR_N) !== 0;
  const e = (mask & DIR_E) !== 0;
  const s = (mask & DIR_S) !== 0;
  const w = (mask & DIR_W) !== 0;
  const count = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);

  if (count === 0) return 'isolated';
  if (count === 1) return 'dead_end';
  if (count === 2) {
    if (n && s) return 'straight_ns';
    if (e && w) return 'straight_ew';
    return 'corner';
  }
  if (count === 3) return 'tee';
  return 'cross';
}

/** True when a Road spans a water tile (Elevation = 0). */
export function isBridgeTile(tile: Tile): boolean {
  return tile.elevation === 0 && tile.road !== undefined;
}

/** Returns a 4-bit mask (N=1, E=2, S=4, W=8) of orthogonally adjacent Embankment tiles. */
export function getEmbankmentBitmask(tiles: Tile[][], x: number, y: number): number {
  let mask = 0;
  if (isInBounds(tiles, x, y - 1) && tiles[y - 1][x].embankment) mask |= DIR_N;
  if (isInBounds(tiles, x + 1, y) && tiles[y][x + 1].embankment) mask |= DIR_E;
  if (isInBounds(tiles, x, y + 1) && tiles[y + 1][x].embankment) mask |= DIR_S;
  if (isInBounds(tiles, x - 1, y) && tiles[y][x - 1].embankment) mask |= DIR_W;
  return mask;
}

/** Returns a 4-bit mask of adjacent water tiles (Elevation = 0). */
export function getAdjacentWaterBitmask(tiles: Tile[][], x: number, y: number): number {
  let mask = 0;
  if (isInBounds(tiles, x, y - 1) && tiles[y - 1][x].elevation === 0) mask |= DIR_N;
  if (isInBounds(tiles, x + 1, y) && tiles[y][x + 1].elevation === 0) mask |= DIR_E;
  if (isInBounds(tiles, x, y + 1) && tiles[y + 1][x].elevation === 0) mask |= DIR_S;
  if (isInBounds(tiles, x - 1, y) && tiles[y][x - 1].elevation === 0) mask |= DIR_W;
  return mask;
}

/**
 * A Tile is waterfront if it is land (Elevation >= 1) and touches at least one
 * orthogonally adjacent water Tile (Elevation = 0).
 */
export function isWaterfrontTile(tiles: Tile[][], x: number, y: number): boolean {
  if (!isInBounds(tiles, x, y)) return false;
  if (tiles[y][x].elevation === 0) return false;
  return getAdjacentWaterBitmask(tiles, x, y) !== 0;
}
