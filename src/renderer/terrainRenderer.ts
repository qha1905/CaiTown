import { GAME_CONFIG } from '../config/gameConfig';
import { getBiomeDefinition } from '../engine/biomes';
import { getVisibleTileRange, gridToScreen } from '../engine/isoProjection';
import type { BiomeDefinition, CameraState, RegionState, Tile } from '../types/city';

const HALF_W = GAME_CONFIG.tileWidth / 2;
const HALF_H = GAME_CONFIG.tileHeight / 2;
const ELEV_STEP = GAME_CONFIG.elevationStepPx;
const BASE_SKIRT_DEPTH = 14;

export interface RenderOptions {
  timeSec: number;
  hoveredTile: { x: number; y: number } | null;
}

function getTileTopColor(tile: Tile, biome: BiomeDefinition): string {
  const alt = (tile.x + tile.y) % 2 === 1;
  if (tile.elevation === 0) {
    return tile.surface === 'deep_water' ? biome.palette.waterDeep : biome.palette.waterShallow;
  }
  if (tile.surface === 'sand') {
    return alt ? biome.palette.lowLandAlt : biome.palette.lowLandTop;
  }
  if (tile.elevation === 1) {
    return alt ? biome.palette.lowLandAlt : biome.palette.lowLandTop;
  }
  if (tile.elevation === 2) {
    return alt ? biome.palette.plainsAlt : biome.palette.plainsTop;
  }
  return alt ? biome.palette.hillAlt : biome.palette.hillTop;
}

function drawDiamondPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}

function drawTreeAccent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  zoom: number,
  variant: number,
  biome: BiomeDefinition,
): void {
  const scale = zoom * (0.78 + (variant % 0.35));
  const trunkH = 5.5 * scale;
  const canopyR = 5.2 * scale;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 30, 18, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx + 2 * scale, cy + 1 * scale, canopyR * 0.95, canopyR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#6b4c32';
  ctx.fillRect(cx - 1.2 * scale, cy - trunkH, 2.4 * scale, trunkH);

  // Canopy base
  ctx.fillStyle = biome.palette.treeColor;
  ctx.beginPath();
  ctx.arc(cx, cy - trunkH - canopyR * 0.5, canopyR, 0, Math.PI * 2);
  ctx.fill();

  // Sunlit crown highlight
  ctx.fillStyle = biome.palette.treeHighlight;
  ctx.beginPath();
  ctx.arc(cx - canopyR * 0.25, cy - trunkH - canopyR * 0.72, canopyR * 0.58, 0, Math.PI * 2);
  ctx.fill();
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: Tile,
  tiles: Tile[][],
  size: number,
  camera: CameraState,
  biome: BiomeDefinition,
  timeSec: number,
  isHovered: boolean,
): void {
  const zoom = camera.zoom;
  const hw = HALF_W * zoom;
  const hh = HALF_H * zoom;

  // Water sits slightly depressed for crisp shoreline depth.
  const drawElev = tile.elevation === 0 ? -0.18 : tile.elevation;
  const center = gridToScreen(tile.x, tile.y, drawElev, camera);
  const cx = center.x;
  const cy = center.y;

  // Determine vertical cliff drop on the front-left (+y neighbor) and front-right (+x neighbor).
  const southNeighborElev =
    tile.y + 1 < size ? (tiles[tile.y + 1][tile.x].elevation === 0 ? -0.18 : tiles[tile.y + 1][tile.x].elevation) : -1.2;
  const eastNeighborElev =
    tile.x + 1 < size ? (tiles[tile.y][tile.x + 1].elevation === 0 ? -0.18 : tiles[tile.y][tile.x + 1].elevation) : -1.2;

  const leftDrop =
    tile.y + 1 === size
      ? (drawElev + 1.0) * ELEV_STEP * zoom + BASE_SKIRT_DEPTH * zoom
      : Math.max(0, (drawElev - southNeighborElev) * ELEV_STEP * zoom);
  const rightDrop =
    tile.x + 1 === size
      ? (drawElev + 1.0) * ELEV_STEP * zoom + BASE_SKIRT_DEPTH * zoom
      : Math.max(0, (drawElev - eastNeighborElev) * ELEV_STEP * zoom);

  // Left cliff face (SW)
  if (leftDrop > 0.5) {
    ctx.fillStyle = tile.elevation === 0 ? biome.palette.cliffDarkLeft : biome.palette.cliffLeft;
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh + leftDrop);
    ctx.lineTo(cx - hw, cy + leftDrop);
    ctx.closePath();
    ctx.fill();
  }

  // Right cliff face (SE)
  if (rightDrop > 0.5) {
    ctx.fillStyle = tile.elevation === 0 ? biome.palette.cliffDarkRight : biome.palette.cliffRight;
    ctx.beginPath();
    ctx.moveTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx, cy + hh + rightDrop);
    ctx.lineTo(cx + hw, cy + rightDrop);
    ctx.closePath();
    ctx.fill();
  }

  // Top diamond surface
  drawDiamondPath(ctx, cx, cy, hw + 0.35, hh + 0.35);
  ctx.fillStyle = getTileTopColor(tile, biome);
  ctx.fill();

  // Animated water shimmer & shoreline foam
  if (tile.elevation === 0) {
    const wave = Math.sin(timeSec * 2.1 + tile.x * 0.65 + tile.y * 0.45);
    if (wave > 0.15) {
      ctx.strokeStyle = biome.palette.waterFoam;
      ctx.globalAlpha = (wave - 0.15) * 0.38;
      ctx.lineWidth = Math.max(1, zoom * 1.1);
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.34, cy + wave * hh * 0.12);
      ctx.lineTo(cx + hw * 0.24, cy + wave * hh * 0.12 - 1 * zoom);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Shoreline foam edge when neighboring land is higher
    const touchesLand =
      (tile.x > 0 && tiles[tile.y][tile.x - 1].elevation > 0) ||
      (tile.y > 0 && tiles[tile.y - 1][tile.x].elevation > 0);
    if (touchesLand) {
      ctx.strokeStyle = biome.palette.waterFoam;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = Math.max(1, zoom * 1.5);
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.9, cy);
      ctx.lineTo(cx, cy - hh * 0.9);
      ctx.lineTo(cx + hw * 0.9, cy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    // Subtle isometric grid line so elevation steps stay crisp and readable.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Subtle elevation highlight rim on hills (level 3)
    if (tile.elevation === 3 && zoom > 0.55) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.85, cy);
      ctx.lineTo(cx, cy - hh * 0.85);
      ctx.stroke();
    }

    // Deterministic decorative trees (not on sand, sparse on plains, denser on hills).
    const isTree =
      tile.surface !== 'sand' &&
      zoom >= 0.48 &&
      ((tile.elevation === 3 && tile.variant > 0.58) ||
        (tile.elevation === 2 && tile.variant > 0.9));
    if (isTree) {
      drawTreeAccent(ctx, cx, cy, zoom, tile.variant, biome);
    }
  }

  // Hover highlight diamond
  if (isHovered) {
    drawDiamondPath(ctx, cx, cy, hw - 0.5, hh - 0.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
    ctx.stroke();
  }
}

/**
 * Renders the full visible 48x48 isometric terrain using depth sorting (x + y ascending)
 * and viewport culling for smooth 60 FPS performance.
 */
export function renderTerrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  region: RegionState,
  camera: CameraState,
  options: RenderOptions,
): void {
  const biome = getBiomeDefinition(region.biome);
  const tiles = region.tiles;
  const size = tiles.length;

  // Pleasant tropical sky/ocean backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0f3c5c');
  bg.addColorStop(0.5, '#155075');
  bg.addColorStop(1, '#0c3048');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const range = getVisibleTileRange(size, camera, width, height, 3);
  const minDepth = range.minX + range.minY;
  const maxDepth = range.maxX + range.maxY;

  for (let depth = minDepth; depth <= maxDepth; depth++) {
    const startX = Math.max(range.minX, depth - range.maxY);
    const endX = Math.min(range.maxX, depth - range.minY);
    for (let x = startX; x <= endX; x++) {
      const y = depth - x;
      const tile = tiles[y][x];
      const isHovered =
        options.hoveredTile !== null &&
        options.hoveredTile.x === x &&
        options.hoveredTile.y === y;
      drawTile(ctx, tile, tiles, size, camera, biome, options.timeSec, isHovered);
    }
  }
}

/** Draws a clean top-down preview map of a Biome terrain onto a small card canvas. */
export function renderBiomePreview(
  canvas: HTMLCanvasElement,
  tiles: Tile[][],
  biomeId: RegionState['biome'],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const biome = getBiomeDefinition(biomeId);
  const size = tiles.length;
  const cellW = canvas.width / size;
  const cellH = canvas.height / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[y][x];
      ctx.fillStyle = getTileTopColor(tile, biome);
      ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
    }
  }
}
