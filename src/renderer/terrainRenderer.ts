import { GAME_CONFIG } from '../config/gameConfig';
import { getRoadDefinition, getZoneDefinition } from '../data/catalog';
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  getAdjacentWaterBitmask,
  getRoadBitmask,
  isBridgeTile,
} from '../engine/autoTiling';
import { getBiomeDefinition } from '../engine/biomes';
import { anchorKey, type PlacementPreview } from '../engine/cityActions';
import type { LightingState } from '../engine/dayNight';
import { getVisibleTileRange, gridToScreen } from '../engine/isoProjection';
import { getStructureSprite } from './spriteCache';
import {
  getDrainageRiskScore,
  getStructureIssues,
  getTileHappiness,
} from '../engine/advisor';
import { TRAFFIC_JAM_THRESHOLD } from '../engine/traffic';
import { FLOOD_THRESHOLD, SEVERE_FLOOD_THRESHOLD } from '../engine/weather';
import type {
  BiomeDefinition,
  CameraState,
  HeatmapMode,
  RegionState,
  StructureData,
  Tile,
  Vehicle,
  WeatherType,
} from '../types/city';

const HALF_W = GAME_CONFIG.tileWidth / 2;
const HALF_H = GAME_CONFIG.tileHeight / 2;
const ELEV_STEP = GAME_CONFIG.elevationStepPx;
const BASE_SKIRT_DEPTH = 14;

export interface RenderOptions {
  timeSec: number;
  hoveredTile: { x: number; y: number } | null;
  heatmapMode?: HeatmapMode;
  /** Fades/hides buildings when laying roads or underground water pipes for clarity. */
  hideBuildings?: boolean;
  /** Draws underground water pipes visibly beneath terrain & faded buildings. */
  showWaterPipes?: boolean;
  vehicles?: Vehicle[];
  preview?: PlacementPreview | null;
  isBulldozePreview?: boolean;
  liftedStructureAnchor?: { x: number; y: number } | null;
  ghostStructure?: {
    defId: string;
    originX: number;
    originY: number;
    width: number;
    height: number;
    valid: boolean;
  } | null;
  selectedHighlight?: { x: number; y: number; width: number; height: number } | null;
  longPressIndicator?: { x: number; y: number; progress: number; canMove: boolean } | null;
  lighting?: LightingState | null;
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
  timeSec: number,
  windIntensity: number,
): void {
  const scale = zoom * (0.78 + (variant % 0.35));
  const trunkH = 5.5 * scale;
  const canopyR = 5.2 * scale;
  const swayAmp = (0.4 + windIntensity * 3.4) * scale;
  const swaySpeed = 1.6 + windIntensity * 3.8;
  const swayX = Math.sin(timeSec * swaySpeed + variant * 18.7) * swayAmp;

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 30, 18, 0.22)';
  ctx.beginPath();
  ctx.ellipse(
    cx + 2 * scale + swayX * 0.25,
    cy + 1 * scale,
    canopyR * 0.95,
    canopyR * 0.45,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#6b4c32';
  ctx.beginPath();
  ctx.moveTo(cx - 1.2 * scale, cy);
  ctx.lineTo(cx + 1.2 * scale, cy);
  ctx.lineTo(cx + 1.0 * scale + swayX * 0.45, cy - trunkH);
  ctx.lineTo(cx - 1.0 * scale + swayX * 0.45, cy - trunkH);
  ctx.closePath();
  ctx.fill();

  // Canopy base
  ctx.fillStyle = biome.palette.treeColor;
  ctx.beginPath();
  ctx.arc(cx + swayX, cy - trunkH - canopyR * 0.5, canopyR, 0, Math.PI * 2);
  ctx.fill();

  // Sunlit crown highlight
  ctx.fillStyle = biome.palette.treeHighlight;
  ctx.beginPath();
  ctx.arc(
    cx + swayX - canopyR * 0.25,
    cy - trunkH - canopyR * 0.72,
    canopyR * 0.58,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

function drawZoneOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  tile: Tile,
): void {
  if (!tile.zone) return;
  const def = getZoneDefinition(tile.zone);
  drawDiamondPath(ctx, cx, cy, hw * 0.92, hh * 0.92);
  ctx.fillStyle = def.fillColor;
  ctx.fill();
  ctx.strokeStyle = def.borderColor;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawRoadTile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  zoom: number,
  tile: Tile,
  tiles: Tile[][],
  wetLevel: number,
  structures?: Record<string, StructureData>,
): void {
  if (!tile.road) return;
  const def = getRoadDefinition(tile.road.type);
  let mask = getRoadBitmask(tiles, tile.x, tile.y);
  if (structures) {
    const isRoundabout = (tx: number, ty: number) => {
      const anchor = tiles[ty]?.[tx]?.structureAnchor;
      if (!anchor) return false;
      return structures[anchorKey(anchor.x, anchor.y)]?.defId === 'roundabout_vn';
    };
    if (isRoundabout(tile.x, tile.y - 1)) mask |= DIR_N;
    if (isRoundabout(tile.x + 1, tile.y)) mask |= DIR_E;
    if (isRoundabout(tile.x, tile.y + 1)) mask |= DIR_S;
    if (isRoundabout(tile.x - 1, tile.y)) mask |= DIR_W;
  }
  const bridge = isBridgeTile(tile);

  // Elevate bridge deck cleanly above the water surface.
  const deckCy = bridge ? cy - ELEV_STEP * zoom * 0.85 : cy;

  if (bridge) {
    // Support piers going down into the river/sea
    ctx.fillStyle = '#64748b';
    const pierW = Math.max(2, 5 * zoom);
    const pierH = ELEV_STEP * zoom * 0.95;
    ctx.fillRect(cx - hw * 0.42 - pierW / 2, deckCy + hh * 0.1, pierW, pierH);
    ctx.fillRect(cx + hw * 0.42 - pierW / 2, deckCy + hh * 0.1, pierW, pierH);
  }

  // Orthogonal isometric edge midpoints:
  // N (y-1) = top-right edge, E (x+1) = bottom-right edge, S (y+1) = bottom-left edge, W (x-1) = top-left edge.
  const midN = { x: cx + hw * 0.5, y: deckCy - hh * 0.5 };
  const midE = { x: cx + hw * 0.5, y: deckCy + hh * 0.5 };
  const midS = { x: cx - hw * 0.5, y: deckCy + hh * 0.5 };
  const midW = { x: cx - hw * 0.5, y: deckCy - hh * 0.5 };

  const connections: Array<{ x: number; y: number }> = [];
  if (mask & DIR_N) connections.push(midN);
  if (mask & DIR_E) connections.push(midE);
  if (mask & DIR_S) connections.push(midS);
  if (mask & DIR_W) connections.push(midW);

  const laneScale =
    def.lanes >= 6 ? 1.08 : def.lanes >= 4 ? 0.94 : def.lanes >= 2 ? 0.78 : 0.62;
  const shoulderW = Math.max(4, 21 * laneScale * zoom);
  const asphaltW = Math.max(3, 16 * laneScale * zoom);
  const center = { x: cx, y: deckCy };

  // Extend each arm well past the tile edge midpoint so clipping to the tile diamond
  // produces a flush, pixel-perfect isometric seam with adjacent road tiles.
  const extConnections = connections.map((pt) => ({
    x: cx + (pt.x - cx) * 1.35,
    y: deckCy + (pt.y - deckCy) * 1.35,
  }));

  const drawRoadPass = (width: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.fillStyle = style;
    ctx.lineWidth = width;
    if (extConnections.length === 0) {
      ctx.beginPath();
      ctx.arc(center.x, center.y, width * 0.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    for (const pt of extConnections) {
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    // Smooth flat junction cap covering the center of curves/T-junctions/4-way intersections
    ctx.beginPath();
    ctx.arc(center.x, center.y, width * 0.5, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.save();
  // Clip strictly to this tile's isometric diamond so neighbor shoulders never notch across asphalt
  drawDiamondPath(ctx, cx, deckCy, hw + 0.6, hh + 0.6);
  ctx.clip();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // Sidewalk / shoulder / bridge deck base
  drawRoadPass(shoulderW, bridge ? '#cbd5e1' : def.shoulderColor);

  // Seamless asphalt road surface
  drawRoadPass(asphaltW, def.asphaltColor);

  // Wet road darkening during rain/storm or local water accumulation
  if (wetLevel > 0.08) {
    drawRoadPass(asphaltW, `rgba(10, 22, 38, ${Math.min(0.45, wetLevel * 0.42)})`);
  }

  // Highlight congested/jammed road segments in vivid red so players immediately see where to upgrade
  const trafficLoad = tile.trafficLoad ?? 0;
  if (trafficLoad >= TRAFFIC_JAM_THRESHOLD) {
    drawRoadPass(Math.max(shoulderW * 0.92, asphaltW + 2 * zoom), 'rgba(239, 68, 68, 0.78)');
  }

  // Clean center lane markings / median (kept slightly short of intersection hubs for crispness)
  if (connections.length > 0 && zoom >= 0.45) {
    const isIntersection = connections.length >= 3;
    const startRatio = isIntersection ? 0.42 : 0;
    ctx.strokeStyle = def.markingColor;
    ctx.lineWidth = Math.max(0.8, (def.hasMedian ? 1.8 : 1.05) * zoom);
    ctx.lineCap = 'butt';
    ctx.setLineDash(def.hasMedian ? [] : [3.2 * zoom, 3.2 * zoom]);
    ctx.beginPath();
    for (const pt of connections) {
      const sx = center.x + (pt.x - center.x) * startRatio;
      const sy = center.y + (pt.y - center.y) * startRatio;
      ctx.moveTo(sx, sy);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Bridge side railings aligned with connected isometric edges
  if (bridge && zoom >= 0.48) {
    const railTargets =
      connections.length > 0
        ? connections
        : [
            { x: cx - hw * 0.45, y: deckCy - hh * 0.45 },
            { x: cx + hw * 0.45, y: deckCy + hh * 0.45 },
          ];
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(1, 1.6 * zoom);
    ctx.lineCap = 'round';
    for (const pt of railTargets) {
      const dx = pt.x - center.x;
      const dy = pt.y - center.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * (shoulderW * 0.52);
      const ny = (dx / len) * (shoulderW * 0.52);
      ctx.beginPath();
      ctx.moveTo(center.x + nx, center.y + ny);
      ctx.lineTo(pt.x + nx, pt.y + ny);
      ctx.moveTo(center.x - nx, center.y - ny);
      ctx.lineTo(pt.x - nx, pt.y - ny);
      ctx.stroke();
    }
  }

  // Boulevard street trees
  if (def.hasTrees && !bridge && zoom >= 0.58) {
    ctx.fillStyle = '#15803d';
    const r = Math.max(1.8, 3.0 * zoom);
    ctx.beginPath();
    ctx.arc(cx, deckCy - hh * 0.62, r, 0, Math.PI * 2);
    ctx.arc(cx, deckCy + hh * 0.62, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inline Drain upgrade grate & badge
  if (tile.road.drainageLevel > 0) {
    const level = tile.road.drainageLevel;
    const drainColor = level === 3 ? '#38bdf8' : level === 2 ? '#0ea5e9' : '#0284c7';
    ctx.fillStyle = drainColor;
    const dw = Math.max(3, 6 * zoom);
    const dh = Math.max(2, 3.5 * zoom);
    ctx.fillRect(cx + hw * 0.2 - dw / 2, deckCy + hh * 0.22 - dh / 2, dw, dh);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(cx + hw * 0.2 - dw / 2, deckCy + hh * 0.22 - dh / 2, dw, dh);

    if (zoom >= 0.72) {
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `bold ${Math.max(8, Math.round(9 * zoom))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`C${level}`, cx + hw * 0.2, deckCy + hh * 0.22 - 7 * zoom);
    }
  }

  ctx.restore();

  // Inline traffic signal pole regulating busy intersections directly on the road tile
  if (tile.road.hasTrafficLight && zoom >= 0.45) {
    const px = cx + hw * 0.24;
    const py = deckCy - hh * 0.2;
    const poleH = Math.max(7, 15 * zoom);
    const boxW = Math.max(3, 4.4 * zoom);
    const boxH = Math.max(6, 9.5 * zoom);
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.1, 1.8 * zoom);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py - poleH);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - boxW / 2, py - poleH - boxH * 0.85, boxW, boxH);
    const phase = Math.floor((Date.now() / 1600 + tile.x + tile.y) % 3);
    const lamps = [
      { dy: 0.2, color: phase === 0 ? '#ef4444' : '#450a0a' },
      { dy: 0.5, color: phase === 1 ? '#facc15' : '#422006' },
      { dy: 0.8, color: phase === 2 ? '#22c55e' : '#052e16' },
    ];
    for (const lamp of lamps) {
      ctx.fillStyle = lamp.color;
      ctx.beginPath();
      ctx.arc(
        px,
        py - poleH - boxH * 0.85 + boxH * lamp.dy,
        Math.max(0.8, 1.15 * zoom),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawEmbankmentTile(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  zoom: number,
  tile: Tile,
  tiles: Tile[][],
): void {
  if (!tile.embankment) return;
  const waterMask = getAdjacentWaterBitmask(tiles, tile.x, tile.y);
  const wallH = Math.max(3, 6 * zoom);

  const nPt = { x: cx, y: cy - hh };
  const ePt = { x: cx + hw, y: cy };
  const sPt = { x: cx, y: cy + hh };
  const wPt = { x: cx - hw, y: cy };

  const drawWallEdge = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    faceColor: string,
  ) => {
    // Wall front face
    ctx.fillStyle = faceColor;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - wallH);
    ctx.lineTo(b.x, b.y - wallH);
    ctx.lineTo(b.x, b.y + 1.5 * zoom);
    ctx.lineTo(a.x, a.y + 1.5 * zoom);
    ctx.closePath();
    ctx.fill();
    // Top coping stone
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.8, 3.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - wallH);
    ctx.lineTo(b.x, b.y - wallH);
    ctx.stroke();
  };

  if (waterMask & DIR_N) drawWallEdge(nPt, ePt, '#64748b');
  if (waterMask & DIR_W) drawWallEdge(wPt, nPt, '#64748b');
  if (waterMask & DIR_E) drawWallEdge(ePt, sPt, '#475569');
  if (waterMask & DIR_S) drawWallEdge(wPt, sPt, '#94a3b8');

  if (waterMask === 0) {
    // Fallback ring if water layout ever changes
    drawDiamondPath(ctx, cx, cy, hw * 0.86, hh * 0.86);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1.5, 2.5 * zoom);
    ctx.stroke();
  }
}

function drawStructureSprite(
  ctx: CanvasRenderingContext2D,
  structure: Pick<
    StructureData,
    'defId' | 'originX' | 'originY' | 'width' | 'height' | 'damaged' | 'buildEndsAt' | 'buildDurationMs'
  >,
  tiles: Tile[][],
  camera: CameraState,
  opts?: { lifted?: boolean; alpha?: number; biome?: string },
): void {
  const sprite = getStructureSprite(
    structure.defId,
    structure.originX * 31 + structure.originY * 17,
    opts?.biome,
  );
  const anchorTile = tiles[structure.originY]?.[structure.originX];
  if (!anchorTile) return;

  const zoom = camera.zoom;
  const drawElev = anchorTile.elevation === 0 ? -0.18 : anchorTile.elevation;
  // Project the center of the footprint onto screen space.
  const centerGridX = structure.originX + (structure.width - 1) / 2;
  const centerGridY = structure.originY + (structure.height - 1) / 2;
  const footprintCenter = gridToScreen(centerGridX, centerGridY, drawElev, camera);
  const bottomVertexY =
    footprintCenter.y + ((structure.width + structure.height) / 2) * HALF_H * zoom;

  const lifted = Boolean(opts?.lifted);
  const scale = lifted ? 1.04 : 1;
  const liftOffsetY = lifted ? 14 * zoom : 0;

  if (lifted) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(
      footprintCenter.x,
      footprintCenter.y + 4 * zoom,
      ((structure.width + structure.height) / 2) * HALF_W * zoom * 0.72,
      ((structure.width + structure.height) / 2) * HALF_H * zoom * 0.56,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  const now = Date.now();
  const isBuilding =
    !opts?.alpha &&
    structure.buildEndsAt !== undefined &&
    structure.buildDurationMs !== undefined &&
    structure.buildDurationMs > 0 &&
    now < structure.buildEndsAt;
  const buildProgress = isBuilding
    ? Math.max(
        0,
        Math.min(1, 1 - (structure.buildEndsAt! - now) / structure.buildDurationMs!),
      )
    : 1;

  const drawW = sprite.logicalWidth * zoom * scale;
  const drawH = sprite.logicalHeight * zoom * scale;
  const drawX = footprintCenter.x - sprite.anchorX * zoom * scale;
  const drawY = bottomVertexY - sprite.anchorY * zoom * scale - liftOffsetY;

  ctx.save();
  if (opts?.alpha !== undefined) {
    ctx.globalAlpha = opts.alpha;
  } else if (lifted) {
    ctx.globalAlpha = 0.92;
  } else if (isBuilding) {
    ctx.globalAlpha = 0.42 + buildProgress * 0.58;
  }
  ctx.drawImage(sprite.canvas as CanvasImageSource, drawX, drawY, drawW, drawH);

  // Construction progress bar & percentage indicator while building
  if (isBuilding && zoom >= 0.42) {
    const barW = Math.max(30, 44 * Math.min(1.2, zoom));
    const barH = 6;
    const barX = footprintCenter.x - barW / 2;
    const barY = footprintCenter.y - Math.max(18, drawH * 0.55);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(barX, barY, barW * buildProgress, barH);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const remainSec = Math.max(0.1, (structure.buildEndsAt! - now) / 1000).toFixed(1);
    ctx.fillText(`Đang xây ${Math.round(buildProgress * 100)}% (${remainSec}s)`, footprintCenter.x, barY - 4);
  }

  // Light storm-damage indicator badge (wrench) without obscuring the building
  if (structure.damaged && !opts?.alpha && zoom >= 0.45) {
    const badgeX = footprintCenter.x;
    const badgeY = drawY + 4 * zoom;
    const r = Math.max(8, 11 * Math.min(1.2, zoom));
    ctx.fillStyle = 'rgba(245, 158, 11, 0.94)';
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = Math.max(1.2, 1.8 * Math.min(1.2, zoom));
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = `bold ${Math.round(r * 1.15)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔧', badgeX, badgeY + 0.5);
  }
  ctx.restore();
}

function drawFloodOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  zoom: number,
  tile: Tile,
  timeSec: number,
): void {
  if (tile.elevation === 0 || tile.waterAccumulation < FLOOD_THRESHOLD) return;
  const severe = tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD;
  const depthRatio = Math.min(
    1,
    (tile.waterAccumulation - FLOOD_THRESHOLD) / (1 - FLOOD_THRESHOLD),
  );
  const rise = (1.5 + depthRatio * 4) * zoom;

  ctx.save();
  // Translucent rising floodwater surface
  drawDiamondPath(ctx, cx, cy - rise * 0.4, hw * 0.96, hh * 0.96);
  ctx.fillStyle = severe
    ? `rgba(14, 116, 144, ${0.46 + depthRatio * 0.22})`
    : `rgba(56, 189, 248, ${0.28 + depthRatio * 0.18})`;
  ctx.fill();

  // Animated water ripple arcs
  const ripple = Math.sin(timeSec * 3.1 + tile.x * 0.8 + tile.y * 0.65);
  const waveY = cy - rise * 0.4 + ripple * hh * 0.14;
  ctx.strokeStyle = severe ? 'rgba(224, 242, 254, 0.72)' : 'rgba(240, 249, 255, 0.62)';
  ctx.lineWidth = Math.max(1, 1.3 * zoom);
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.45, waveY);
  ctx.quadraticCurveTo(cx - hw * 0.12, waveY - 2.2 * zoom, cx + hw * 0.12, waveY);
  ctx.quadraticCurveTo(cx + hw * 0.3, waveY + 2 * zoom, cx + hw * 0.48, waveY);
  ctx.stroke();

  if (severe) {
    // Secondary ripple for deeper flooding
    const ripple2 = Math.sin(timeSec * 2.5 + tile.x * 1.1 - tile.y * 0.9);
    const waveY2 = cy + hh * 0.22 - rise * 0.3 + ripple2 * hh * 0.1;
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.3, waveY2);
    ctx.lineTo(cx + hw * 0.28, waveY2);
    ctx.stroke();
  }
  ctx.restore();
}

function getHeatmapColor(
  region: RegionState,
  tile: Tile,
  mode: HeatmapMode,
): string | null {
  if (mode === 'none') return null;

  switch (mode) {
    case 'power': {
      if (tile.elevation === 0 && !tile.road) return null;
      if (tile.hasPower) return 'rgba(250, 204, 21, 0.52)';
      if (tile.zone || tile.structureAnchor) return 'rgba(239, 68, 68, 0.55)';
      return 'rgba(15, 23, 42, 0.22)';
    }
    case 'water': {
      if (tile.elevation === 0 && !tile.road) return null;
      if (tile.hasWater) return 'rgba(56, 189, 248, 0.54)';
      if (tile.zone || tile.structureAnchor) return 'rgba(239, 68, 68, 0.55)';
      return 'rgba(15, 23, 42, 0.22)';
    }
    case 'drainage': {
      if (tile.elevation === 0) return null;
      const risk = getDrainageRiskScore(tile);
      if (risk >= 65) return 'rgba(220, 38, 38, 0.58)';
      if (risk >= 40) return 'rgba(249, 115, 22, 0.5)';
      if (risk >= 20) return 'rgba(250, 204, 21, 0.42)';
      return 'rgba(34, 197, 94, 0.36)';
    }
    case 'traffic': {
      if (!tile.road) return tile.elevation === 0 ? null : 'rgba(15, 23, 42, 0.14)';
      const load = tile.trafficLoad ?? 0;
      if (load >= TRAFFIC_JAM_THRESHOLD) return 'rgba(239, 68, 68, 0.72)';
      if (load >= 32) return 'rgba(250, 204, 21, 0.62)';
      return 'rgba(34, 197, 94, 0.5)';
    }
    case 'pollution': {
      if (tile.elevation === 0) return null;
      const pol = tile.pollution ?? 0;
      if (pol <= 0) return 'rgba(34, 197, 94, 0.18)';
      if (pol >= 50) return 'rgba(168, 85, 247, 0.62)';
      if (pol >= 25) return 'rgba(249, 115, 22, 0.52)';
      return 'rgba(250, 204, 21, 0.4)';
    }
    case 'happiness': {
      if (tile.elevation === 0) return null;
      const happy = getTileHappiness(region, tile);
      if (happy >= 70) return 'rgba(16, 185, 129, 0.5)';
      if (happy >= 45) return 'rgba(250, 204, 21, 0.44)';
      return 'rgba(239, 68, 68, 0.55)';
    }
  }
}

function drawHeatmapOverlay(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  region: RegionState,
  tile: Tile,
  mode: HeatmapMode,
): void {
  const color = getHeatmapColor(region, tile, mode);
  if (!color) return;
  drawDiamondPath(ctx, cx, cy, hw * 0.96, hh * 0.96);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawVehicle(
  ctx: CanvasRenderingContext2D,
  v: Vehicle,
  tiles: Tile[][],
  camera: CameraState,
  timeSec: number,
): void {
  const curTile = tiles[v.tileY]?.[v.tileX];
  const nextTile = tiles[v.nextY]?.[v.nextX];
  if (!curTile?.road || !nextTile?.road) return;

  const zoom = camera.zoom;
  if (zoom < 0.38) return;

  const curElev = curTile.elevation === 0 ? -0.18 : curTile.elevation;
  const nextElev = nextTile.elevation === 0 ? -0.18 : nextTile.elevation;
  const curBridge = isBridgeTile(curTile);
  const nextBridge = isBridgeTile(nextTile);

  const p0 = gridToScreen(v.tileX, v.tileY, curElev, camera);
  const p1 = gridToScreen(v.nextX, v.nextY, nextElev, camera);
  if (curBridge) p0.y -= ELEV_STEP * zoom * 0.85;
  if (nextBridge) p1.y -= ELEV_STEP * zoom * 0.85;

  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  // Right-hand lane perpendicular normal in screen space (Vietnam right-hand traffic)
  const nx = -dy / len;
  const ny = dx / len;
  const lanePx = v.laneOffset * 16 * zoom;

  const x = p0.x + dx * v.progress + nx * lanePx;
  const y = p0.y + dy * v.progress + ny * lanePx;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Subtle shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  const s = Math.max(0.65, zoom);

  switch (v.type) {
    case 'motorbike': {
      ctx.fillRect(-2.6 * s, -1.2 * s + 1 * s, 5.2 * s, 2.4 * s);
      // Bike body
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8 * s, 1.15 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Rider helmet dot (classic Vietnamese motorbike silhouette)
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-0.2 * s, -0.5 * s, 1.1 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'car': {
      ctx.fillRect(-4.6 * s, -2.1 * s + 1.2 * s, 9.2 * s, 4.2 * s);
      ctx.fillStyle = v.color;
      ctx.fillRect(-4.5 * s, -2.2 * s, 9 * s, 4.4 * s);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-1.5 * s, -1.7 * s, 3.6 * s, 3.4 * s);
      break;
    }
    case 'bus': {
      ctx.fillRect(-7.2 * s, -2.6 * s + 1.4 * s, 14.4 * s, 5.2 * s);
      ctx.fillStyle = v.color;
      ctx.fillRect(-7 * s, -2.6 * s, 14 * s, 5.2 * s);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(-5.2 * s, -2.0 * s, 10.6 * s, 1.4 * s);
      ctx.fillRect(-5.2 * s, 0.6 * s, 10.6 * s, 1.4 * s);
      break;
    }
    case 'truck': {
      ctx.fillRect(-6.4 * s, -2.5 * s + 1.4 * s, 12.8 * s, 5.0 * s);
      // Cargo box
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-6.2 * s, -2.5 * s, 8.6 * s, 5.0 * s);
      // Cab
      ctx.fillStyle = v.color;
      ctx.fillRect(2.4 * s, -2.3 * s, 3.8 * s, 4.6 * s);
      break;
    }
    case 'fire_truck': {
      ctx.fillRect(-6.4 * s, -2.5 * s + 1.4 * s, 12.8 * s, 5.0 * s);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-6.2 * s, -2.5 * s, 12.4 * s, 5.0 * s);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-4.5 * s, -1.4 * s, 6.5 * s, 2.8 * s);
      // Flashing siren light
      const flash = Math.floor(timeSec * 6) % 2 === 0;
      ctx.fillStyle = flash ? '#38bdf8' : '#fef08a';
      ctx.beginPath();
      ctx.arc(3.5 * s, 0, 1.4 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ambulance': {
      ctx.fillRect(-5.8 * s, -2.3 * s + 1.3 * s, 11.6 * s, 4.6 * s);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-5.6 * s, -2.3 * s, 11.2 * s, 4.6 * s);
      // Red cross stripe
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-3.2 * s, -0.7 * s, 4.4 * s, 1.4 * s);
      ctx.fillRect(-1.7 * s, -2.0 * s, 1.4 * s, 4.0 * s);
      const flash = Math.floor(timeSec * 6) % 2 === 0;
      ctx.fillStyle = flash ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(3.2 * s, 0, 1.3 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawWarningBadge(
  ctx: CanvasRenderingContext2D,
  structure: StructureData,
  region: RegionState,
  camera: CameraState,
  timeSec: number,
  spriteLogicalHeight: number,
  spriteAnchorY: number,
): void {
  const issues = getStructureIssues(region, structure);
  if (issues.length === 0) return;

  const zoom = camera.zoom;
  if (zoom < 0.42) return;

  const anchorTile = region.tiles[structure.originY]?.[structure.originX];
  if (!anchorTile) return;

  const drawElev = anchorTile.elevation === 0 ? -0.18 : anchorTile.elevation;
  const centerGridX = structure.originX + (structure.width - 1) / 2;
  const centerGridY = structure.originY + (structure.height - 1) / 2;
  const footprintCenter = gridToScreen(centerGridX, centerGridY, drawElev, camera);
  const bottomVertexY =
    footprintCenter.y + ((structure.width + structure.height) / 2) * HALF_H * zoom;
  const topY = bottomVertexY - spriteAnchorY * zoom + (spriteLogicalHeight * 0.04) * zoom;

  const bob = Math.sin(timeSec * 4.5 + structure.originX * 1.1 + structure.originY * 0.7) * 2.5 * Math.min(1.1, zoom);
  const badgeX = footprintCenter.x;
  const badgeY = topY - 8 * zoom + bob;
  const r = Math.max(7.5, 10 * Math.min(1.15, zoom));

  const isCritical =
    issues.includes('storm_damage') ||
    issues.includes('severe_flood') ||
    issues.includes('no_power') ||
    issues.includes('no_water');

  ctx.save();
  ctx.fillStyle = isCritical ? 'rgba(220, 38, 38, 0.94)' : 'rgba(245, 158, 11, 0.94)';
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fefce8';
  ctx.lineWidth = Math.max(1.2, 1.8 * Math.min(1.15, zoom));
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(r * 1.25)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', badgeX, badgeY + 0.5);
  ctx.restore();
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: Tile,
  tiles: Tile[][],
  region: RegionState,
  size: number,
  camera: CameraState,
  biome: BiomeDefinition,
  timeSec: number,
  isHovered: boolean,
  weatherIntensity: number,
  heatmapMode: HeatmapMode,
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
  }

  // Zone overlay on empty designated land
  if (tile.zone && !tile.structureAnchor && !tile.road) {
    drawZoneOverlay(ctx, cx, cy, hw, hh, tile);
  }

  // Auto-tiled road / bridge / inline drain
  if (tile.road) {
    const wetLevel = Math.max(weatherIntensity, tile.waterAccumulation);
    drawRoadTile(ctx, cx, cy, hw, hh, zoom, tile, tiles, wetLevel, region.structures);
  }

  // Rising floodwater overlay & ripples on flooded land tiles
  if (tile.elevation > 0 && tile.waterAccumulation >= FLOOD_THRESHOLD) {
    drawFloodOverlay(ctx, cx, cy, hw, hh, zoom, tile, timeSec);
  }

  // Auto-tiled waterfront embankment
  if (tile.embankment) {
    drawEmbankmentTile(ctx, cx, cy, hw, hh, zoom, tile, tiles);
  }

  // Deterministic decorative trees only on empty undeveloped land
  const isOccupied = Boolean(tile.road || tile.zone || tile.structureAnchor || tile.embankment);
  if (tile.elevation > 0 && !isOccupied) {
    const isTree =
      tile.surface !== 'sand' &&
      zoom >= 0.48 &&
      ((tile.elevation === 3 && tile.variant > 0.58) ||
        (tile.elevation === 2 && tile.variant > 0.9));
    if (isTree) {
      drawTreeAccent(ctx, cx, cy, zoom, tile.variant, biome, timeSec, weatherIntensity);
    }
  }

  // 6-layer data heatmap overlay
  if (heatmapMode !== 'none') {
    drawHeatmapOverlay(ctx, cx, cy, hw, hh, region, tile, heatmapMode);
  }

  // Hover highlight diamond (when no build/bulldoze preview is active)
  if (isHovered) {
    drawDiamondPath(ctx, cx, cy, hw - 0.5, hh - 0.5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
    ctx.stroke();
  }
}

function drawWeatherAtmosphere(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  weatherType: WeatherType,
  intensity: number,
  timeSec: number,
): void {
  if (weatherType === 'sunny' || intensity <= 0.01) return;

  ctx.save();
  // Atmospheric tropical overcast tint
  ctx.fillStyle =
    weatherType === 'storm'
      ? `rgba(12, 24, 42, ${0.28 * intensity})`
      : `rgba(15, 34, 54, ${0.15 * intensity})`;
  ctx.fillRect(0, 0, width, height);

  // Slanted rain streaks
  const dropCount = weatherType === 'storm' ? 140 : 75;
  const speed = weatherType === 'storm' ? 880 : 620;
  const slantX = weatherType === 'storm' ? -22 : -11;
  const lenY = weatherType === 'storm' ? 28 : 18;

  ctx.strokeStyle =
    weatherType === 'storm'
      ? 'rgba(224, 242, 254, 0.42)'
      : 'rgba(186, 230, 253, 0.34)';
  ctx.lineWidth = weatherType === 'storm' ? 1.5 : 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();

  const spanW = width + 240;
  const spanH = height + 120;
  for (let i = 0; i < dropCount; i++) {
    const seedX = (i * 197.3) % spanW;
    const seedY = (i * 89.7) % spanH;
    const px = ((seedX - timeSec * (weatherType === 'storm' ? 260 : 110)) % spanW + spanW) % spanW - 120;
    const py = ((seedY + timeSec * speed) % spanH) - 60;
    ctx.moveTo(px, py);
    ctx.lineTo(px + slantX, py + lenY);
  }
  ctx.stroke();

  // Short tropical lightning flash & jagged bolt during storm
  if (weatherType === 'storm') {
    const cycle = timeSec % 6.8;
    if (cycle < 0.16) {
      const flashAlpha = (1 - cycle / 0.16) * 0.32;
      ctx.fillStyle = `rgba(241, 245, 249, ${flashAlpha})`;
      ctx.fillRect(0, 0, width, height);

      if (cycle < 0.1) {
        const boltX = width * (0.2 + ((Math.floor(timeSec / 6.8) * 37) % 60) / 100);
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.95, flashAlpha * 3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(boltX, 0);
        ctx.lineTo(boltX - 18, height * 0.12);
        ctx.lineTo(boltX + 12, height * 0.21);
        ctx.lineTo(boltX - 24, height * 0.36);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/**
 * Renders the full visible 48x48 isometric terrain, auto-tiled roads/bridges/embankments,
 * zones, and cached HD structure sprites using depth sorting (x + y ascending).
 */
function drawDayNightLightingAndLights(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  region: RegionState,
  camera: CameraState,
  range: { minX: number; maxX: number; minY: number; maxY: number },
  lighting: LightingState,
  timeSec: number,
  hideBuildings = false,
): void {
  const { overlayR, overlayG, overlayB, overlayAlpha, nightFactor } = lighting;

  // Ambient dawn/dusk/night color wash across the terrain and buildings
  if (overlayAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(${overlayR}, ${overlayG}, ${overlayB}, ${overlayAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Emissive warm streetlights & glowing building windows when evening/night settles
  if (nightFactor <= 0.12) return;

  const tiles = region.tiles;
  const zoom = camera.zoom;
  const glowIntensity = Math.min(1, (nightFactor - 0.12) / 0.88);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Streetlights along visible road tiles
  for (let y = range.minY; y <= range.maxY; y++) {
    const row = tiles[y];
    if (!row) continue;
    for (let x = range.minX; x <= range.maxX; x++) {
      const tile = row[x];
      if (!tile?.road) continue;
      // Place warm streetlamps with pleasing spacing (every tile on bridges/boulevards, sparser on dirt)
      const isBridge = tile.elevation === 0;
      const isMajor =
        tile.road.type === 'boulevard' ||
        tile.road.type === 'highway' ||
        tile.road.type === 'expressway';
      if (!isBridge && !isMajor && (x + y) % 2 !== 0) continue;

      const drawElev = isBridge ? -0.18 : tile.elevation;
      const deckOffset = isBridge ? ELEV_STEP * zoom * 0.85 : 0;
      const p = gridToScreen(x, y, drawElev, camera);
      const lampX = p.x + ((x % 2 === 0 ? -1 : 1) * HALF_W * 0.28 * zoom);
      const lampY = p.y - deckOffset - 4 * zoom;
      const radius = Math.max(8, (isMajor ? 22 : isBridge ? 20 : 16) * zoom);

      const grad = ctx.createRadialGradient(lampX, lampY, 0.5, lampX, lampY, radius);
      const alpha = (isMajor ? 0.34 : 0.26) * glowIntensity;
      grad.addColorStop(0, `rgba(255, 240, 178, ${(alpha * 1.45).toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(251, 191, 36, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(251, 191, 36, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lampX, lampY, radius, 0, Math.PI * 2);
      ctx.fill();

      // Tiny crisp warm lamp bulb
      ctx.fillStyle = `rgba(255, 250, 210, ${(0.85 * glowIntensity).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(lampX, lampY, Math.max(1.1, 1.8 * zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Illuminated windows on visible structures (hidden when overlays fade buildings)
  if (!hideBuildings) {
    for (const structure of Object.values(region.structures ?? {})) {
    const inView =
      structure.originX + structure.width - 1 >= range.minX &&
      structure.originX <= range.maxX &&
      structure.originY + structure.height - 1 >= range.minY &&
      structure.originY <= range.maxY;
    if (!inView) continue;

    const anchorTile = tiles[structure.originY]?.[structure.originX];
    if (!anchorTile) continue;

    const sprite = getStructureSprite(
      structure.defId,
      structure.originX * 31 + structure.originY * 17,
      region.biome,
    );
    const drawElev = anchorTile.elevation === 0 ? -0.18 : anchorTile.elevation;
    const centerGridX = structure.originX + (structure.width - 1) / 2;
    const centerGridY = structure.originY + (structure.height - 1) / 2;
    const center = gridToScreen(centerGridX, centerGridY, drawElev, camera);
    const bottomVertexY =
      center.y + ((structure.width + structure.height) / 2) * HALF_H * zoom;
    const drawH = sprite.logicalHeight * zoom;
    const topY = bottomVertexY - sprite.anchorY * zoom;

    const flicker = structure.damaged
      ? 0.35 + 0.35 * Math.max(0, Math.sin(timeSec * 14 + structure.originX * 3.1))
      : 1;

    // Soft ambient warm aura around the building facade
    const auraR = Math.max(14, ((structure.width + structure.height) * 14 + 8) * zoom);
    const auraY = topY + drawH * 0.56;
    const auraGrad = ctx.createRadialGradient(center.x, auraY, 1, center.x, auraY, auraR);
    auraGrad.addColorStop(
      0,
      `rgba(255, 214, 120, ${(0.22 * glowIntensity * flicker).toFixed(3)})`,
    );
    auraGrad.addColorStop(1, 'rgba(255, 196, 84, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(center.x, auraY, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Deterministic glowing window dots on left & right facades
    const rows = Math.min(4, Math.max(1, Math.round(drawH / (18 * Math.max(0.45, zoom)))));
    const cols = Math.min(3, Math.max(1, structure.width));
    const winW = Math.max(1.6, 3.2 * zoom);
    const winH = Math.max(1.4, 2.6 * zoom);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = Math.abs(
          Math.sin(
            structure.originX * 12.9898 +
              structure.originY * 78.233 +
              r * 45.164 +
              c * 93.7,
          ),
        );
        if (hash < 0.25) continue;

        const yFrac = 0.44 + (r / Math.max(1, rows)) * 0.34;
        const wy = topY + drawH * yFrac;
        const spread = (c + 0.5 - cols / 2) * (9 * zoom);
        const sideOffset = (6 + structure.width * 3.5) * zoom;

        ctx.fillStyle = `rgba(255, 244, 184, ${(0.82 * glowIntensity * flicker).toFixed(3)})`;
        // Left facade window
        ctx.fillRect(center.x - sideOffset + spread * 0.65 - winW / 2, wy - winH / 2, winW, winH);
        // Right facade window
        ctx.fillRect(center.x + sideOffset + spread * 0.65 - winW / 2, wy - winH / 2 + 1.2 * zoom, winW, winH);
      }
    }
  }
  }

  ctx.restore();
}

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
  const weatherType: WeatherType = region.weather?.current ?? 'sunny';
  const weatherIntensity = region.weather?.intensity ?? 0;
  const lighting = options.lighting ?? null;

  // Dynamic tropical sky/ocean backdrop gradient synced to Day/Night cycle
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, lighting ? lighting.skyTop : '#0f3c5c');
  bg.addColorStop(0.5, lighting ? lighting.skyMid : '#155075');
  bg.addColorStop(1, lighting ? lighting.skyBottom : '#0c3048');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const range = getVisibleTileRange(size, camera, width, height, 3);
  const minDepth = range.minX + range.minY;
  const maxDepth = range.maxX + range.maxY;

  // Index structures by their front-most footprint depth for accurate isometric sorting.
  const structuresByDepth = new Map<number, StructureData[]>();
  for (const structure of Object.values(region.structures ?? {})) {
    const frontDepth =
      structure.originX + structure.width - 1 + (structure.originY + structure.height - 1);
    let bucket = structuresByDepth.get(frontDepth);
    if (!bucket) {
      bucket = [];
      structuresByDepth.set(frontDepth, bucket);
    }
    bucket.push(structure);
  }

  const heatmapMode: HeatmapMode = options.heatmapMode ?? 'none';
  const vehiclesByDepth = new Map<number, Vehicle[]>();
  if (options.vehicles && options.vehicles.length > 0) {
    for (const v of options.vehicles) {
      const depth = Math.max(v.tileX + v.tileY, v.nextX + v.nextY);
      let bucket = vehiclesByDepth.get(depth);
      if (!bucket) {
        bucket = [];
        vehiclesByDepth.set(depth, bucket);
      }
      bucket.push(v);
    }
  }

  const preview = options.preview ?? null;

  const hideBuildings = Boolean(options.hideBuildings);
  const showWaterPipes = Boolean(options.showWaterPipes) || heatmapMode === 'water';

  for (let depth = minDepth; depth <= maxDepth; depth++) {
    const startX = Math.max(range.minX, depth - range.maxY);
    const endX = Math.min(range.maxX, depth - range.minY);
    for (let x = startX; x <= endX; x++) {
      const y = depth - x;
      const tile = tiles[y][x];
      const isHovered =
        !preview &&
        options.hoveredTile !== null &&
        options.hoveredTile.x === x &&
        options.hoveredTile.y === y;
      drawTile(
        ctx,
        tile,
        tiles,
        region,
        size,
        camera,
        biome,
        options.timeSec,
        isHovered,
        weatherIntensity,
        heatmapMode,
      );

      // Underground water pipes (visible in water_pipe tool or water coverage overlay)
      if (showWaterPipes && tile.hasWaterPipe) {
        const pt = gridToScreen(x, y, tile.elevation === 0 ? 0 : tile.elevation, camera);
        const hw = (GAME_CONFIG.tileWidth / 2) * camera.zoom;
        const hh = (GAME_CONFIG.tileHeight / 2) * camera.zoom;
        const pipeW = Math.max(3, 6.5 * camera.zoom);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = tile.hasWater ? '#0ea5e9' : '#b45309';
        ctx.lineWidth = pipeW;
        ctx.beginPath();
        const dirs = [
          { dx: 0, dy: -1, mx: hw * 0.5, my: -hh * 0.5 },
          { dx: 1, dy: 0, mx: hw * 0.5, my: hh * 0.5 },
          { dx: 0, dy: 1, mx: -hw * 0.5, my: hh * 0.5 },
          { dx: -1, dy: 0, mx: -hw * 0.5, my: -hh * 0.5 },
        ];
        let connected = false;
        for (const d of dirs) {
          if (tiles[y + d.dy]?.[x + d.dx]?.hasWaterPipe) {
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(pt.x + d.mx, pt.y + d.my);
            connected = true;
          }
        }
        if (!connected) {
          ctx.moveTo(pt.x - 1, pt.y);
          ctx.lineTo(pt.x + 1, pt.y);
        }
        ctx.stroke();
        // Pipe highlight strip
        ctx.strokeStyle = tile.hasWater ? '#bae6fd' : '#fdba74';
        ctx.lineWidth = Math.max(1, pipeW * 0.35);
        ctx.stroke();
        ctx.restore();
      }
    }

    const vehBucket = vehiclesByDepth.get(depth);
    if (vehBucket) {
      for (const v of vehBucket) {
        drawVehicle(ctx, v, tiles, camera, options.timeSec);
      }
    }

    const bucket = structuresByDepth.get(depth);
    if (bucket) {
      ctx.save();
      if (hideBuildings) {
        ctx.globalAlpha = 0.16;
      }
      for (const structure of bucket) {
        const isLifted =
          options.liftedStructureAnchor != null &&
          structure.originX === options.liftedStructureAnchor.x &&
          structure.originY === options.liftedStructureAnchor.y;
        drawStructureSprite(ctx, structure, tiles, camera, {
          lifted: isLifted,
          biome: biome.id,
        });
      }
      ctx.restore();
    }

    // Overhead power poles & cables drawn cleanly above terrain (and clearly visible in power mode)
    for (let x = startX; x <= endX; x++) {
      const y = depth - x;
      const tile = tiles[y][x];
      if (!tile.hasPowerLine) continue;
      const pt = gridToScreen(x, y, tile.elevation === 0 ? 0 : tile.elevation, camera);
      const hw = (GAME_CONFIG.tileWidth / 2) * camera.zoom;
      const hh = (GAME_CONFIG.tileHeight / 2) * camera.zoom;
      const poleH = Math.max(10, 22 * camera.zoom);
      ctx.save();
      // Pole shaft
      ctx.strokeStyle = tile.hasPower ? '#1e293b' : '#475569';
      ctx.lineWidth = Math.max(1.2, 2.2 * camera.zoom);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x, pt.y - poleH);
      ctx.stroke();
      // Crossbar
      ctx.beginPath();
      ctx.moveTo(pt.x - 5 * camera.zoom, pt.y - poleH + 3 * camera.zoom);
      ctx.lineTo(pt.x + 5 * camera.zoom, pt.y - poleH + 3 * camera.zoom);
      ctx.stroke();
      // Glowing insulator dot if energized
      ctx.fillStyle = tile.hasPower ? '#facc15' : '#94a3b8';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - poleH, Math.max(1.5, 2.2 * camera.zoom), 0, Math.PI * 2);
      ctx.fill();
      // Wires to adjacent power line tiles
      ctx.strokeStyle = tile.hasPower ? 'rgba(250, 204, 21, 0.85)' : 'rgba(30, 41, 59, 0.8)';
      ctx.lineWidth = Math.max(0.8, 1.3 * camera.zoom);
      const dirs = [
        { dx: 0, dy: -1, mx: hw * 0.5, my: -hh * 0.5 },
        { dx: 1, dy: 0, mx: hw * 0.5, my: hh * 0.5 },
        { dx: 0, dy: 1, mx: -hw * 0.5, my: hh * 0.5 },
        { dx: -1, dy: 0, mx: -hw * 0.5, my: -hh * 0.5 },
      ];
      for (const d of dirs) {
        if (tiles[y + d.dy]?.[x + d.dx]?.hasPowerLine) {
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y - poleH + 2 * camera.zoom);
          ctx.lineTo(pt.x + d.mx, pt.y + d.my - poleH + 2 * camera.zoom);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Smooth Day/Night ambient tint + glowing streetlights & illuminated windows
  if (lighting) {
    drawDayNightLightingAndLights(
      ctx,
      width,
      height,
      region,
      camera,
      range,
      lighting,
      options.timeSec,
      Boolean(options.hideBuildings),
    );
  }

  // Draw floating `!` warning badges on top of structures so they stay readable
  for (const structure of Object.values(region.structures ?? {})) {
    const inView =
      structure.originX + structure.width - 1 >= range.minX &&
      structure.originX <= range.maxX &&
      structure.originY + structure.height - 1 >= range.minY &&
      structure.originY <= range.maxY;
    if (!inView) continue;
    const isLifted =
      options.liftedStructureAnchor != null &&
      structure.originX === options.liftedStructureAnchor.x &&
      structure.originY === options.liftedStructureAnchor.y;
    if (isLifted) continue;
    const sprite = getStructureSprite(
      structure.defId,
      structure.originX * 31 + structure.originY * 17,
      biome.id,
    );
    drawWarningBadge(
      ctx,
      structure,
      region,
      camera,
      options.timeSec,
      sprite.logicalHeight,
      sprite.anchorY,
    );
  }

  // Selected target highlight while Quick Edit menu is open
  if (options.selectedHighlight) {
    const sel = options.selectedHighlight;
    const zoom = camera.zoom;
    const hw = HALF_W * zoom;
    const hh = HALF_H * zoom;
    for (let dy = 0; dy < sel.height; dy++) {
      for (let dx = 0; dx < sel.width; dx++) {
        const tx = sel.x + dx;
        const ty = sel.y + dy;
        if (ty < 0 || ty >= size || tx < 0 || tx >= size) continue;
        const tile = tiles[ty][tx];
        const drawElev = tile.elevation === 0 ? -0.18 : tile.elevation;
        const c = gridToScreen(tx, ty, drawElev, camera);
        drawDiamondPath(ctx, c.x, c.y, hw - 0.5, hh - 0.5);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = Math.max(2, 2.6 * zoom);
        ctx.stroke();
      }
    }
  }

  // Cable-stayed bridge pylons & fan cables (kiểu Cầu Mỹ Thuận) for major rivers (span >= 5 tiles)
  if (camera.zoom >= 0.42) {
    const zoom = camera.zoom;
    const deckLift = ELEV_STEP * zoom * 0.85;
    const glow = lighting?.nightFactor ?? 0;

    const drawCableBridgeSpan = (
      x0: number,
      y0: number,
      dx: number,
      dy: number,
      length: number,
    ) => {
      if (length < 5) return;
      const deckPt = (idx: number) => {
        const tx = x0 + dx * idx;
        const ty = y0 + dy * idx;
        const s = gridToScreen(tx, ty, -0.18, camera);
        return { x: s.x, y: s.y - deckLift };
      };

      // Perpendicular offset in screen space so twin pylon legs straddle the bridge width cleanly
      const pStart = deckPt(0);
      const pEnd = deckPt(length - 1);
      const vLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y) || 1;
      const perpX = -(pEnd.y - pStart.y) / vLen;
      const perpY = (pEnd.x - pStart.x) / vLen;
      const halfSpread = 8.5 * zoom;
      const towerH = (length >= 8 ? 64 : 52) * zoom;

      const towerIndices =
        length >= 8
          ? [Math.round((length - 1) * 0.28), Math.round((length - 1) * 0.72)]
          : [Math.round((length - 1) * 0.5)];

      ctx.save();
      for (const tIdx of towerIndices) {
        const base = deckPt(tIdx);
        const legLBase = { x: base.x - perpX * halfSpread, y: base.y - perpY * halfSpread };
        const legRBase = { x: base.x + perpX * halfSpread, y: base.y + perpY * halfSpread };
        const legLTop = { x: base.x - perpX * halfSpread * 0.72, y: base.y - perpY * halfSpread * 0.72 - towerH };
        const legRTop = { x: base.x + perpX * halfSpread * 0.72, y: base.y + perpY * halfSpread * 0.72 - towerH };

        // Fan-shaped stay cables (both directions along the bridge span)
        const reach = length >= 8 ? Math.max(2.2, length * 0.34) : length * 0.48;
        const cableCount = 7;
        ctx.strokeStyle =
          glow > 0.12
            ? `rgba(224, 242, 254, ${(0.55 + glow * 0.35).toFixed(2)})`
            : 'rgba(241, 245, 249, 0.78)';
        ctx.lineWidth = Math.max(0.65, 0.9 * zoom);
        for (const side of [-1, 1] as const) {
          for (let c = 1; c <= cableCount; c++) {
            const frac = c / cableCount;
            const deckPos = deckPt(tIdx + side * frac * reach);
            const anchorOffX = perpX * halfSpread * 0.72;
            const anchorOffY = perpY * halfSpread * 0.72;
            const cableTopY = towerH * (0.58 + 0.38 * frac);
            // Left fan
            ctx.beginPath();
            ctx.moveTo(base.x - anchorOffX, base.y - anchorOffY - cableTopY);
            ctx.lineTo(deckPos.x - perpX * halfSpread * 0.78, deckPos.y - perpY * halfSpread * 0.78);
            ctx.stroke();
            // Right fan
            ctx.beginPath();
            ctx.moveTo(base.x + anchorOffX, base.y + anchorOffY - cableTopY);
            ctx.lineTo(deckPos.x + perpX * halfSpread * 0.78, deckPos.y + perpY * halfSpread * 0.78);
            ctx.stroke();
          }
        }

        // Nighttime white/blue tower spotlight glow
        if (glow > 0.1) {
          const halo = ctx.createRadialGradient(
            base.x,
            base.y - towerH * 0.65,
            2,
            base.x,
            base.y - towerH * 0.65,
            towerH * 0.75,
          );
          halo.addColorStop(0, `rgba(224, 242, 254, ${(0.32 * glow).toFixed(2)})`);
          halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(base.x, base.y - towerH * 0.65, towerH * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }

        // Concrete piers going down into river
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(2, 3.6 * zoom);
        ctx.beginPath();
        ctx.moveTo(legLBase.x, legLBase.y);
        ctx.lineTo(legLBase.x, legLBase.y + deckLift + 4 * zoom);
        ctx.moveTo(legRBase.x, legRBase.y);
        ctx.lineTo(legRBase.x, legRBase.y + deckLift + 4 * zoom);
        ctx.stroke();

        // White tapered H-pylon legs
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(2, 3.4 * zoom);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(legLBase.x, legLBase.y);
        ctx.lineTo(legLTop.x, legLTop.y);
        ctx.moveTo(legRBase.x, legRBase.y);
        ctx.lineTo(legRTop.x, legRTop.y);
        ctx.stroke();

        // Two horizontal crossbeams forming the unmistakable Mỹ Thuận H-tower
        for (const r of [0.36, 0.78]) {
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = Math.max(1.5, 2.6 * zoom);
          ctx.beginPath();
          ctx.moveTo(
            legLBase.x + (legLTop.x - legLBase.x) * r,
            legLBase.y + (legLTop.y - legLBase.y) * r,
          );
          ctx.lineTo(
            legRBase.x + (legRTop.x - legRBase.x) * r,
            legRBase.y + (legRTop.y - legRBase.y) * r,
          );
          ctx.stroke();
        }

        // Red aviation warning beacons on top tips
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(legLTop.x, legLTop.y, Math.max(1.4, 2.1 * zoom), 0, Math.PI * 2);
        ctx.arc(legRTop.x, legRTop.y, Math.max(1.4, 2.1 * zoom), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const isBridgeAt = (x: number, y: number) => {
      const t = tiles[y]?.[x];
      return Boolean(t && t.elevation === 0 && t.road);
    };

    // Horizontal (E-W) bridge spans
    for (let y = 0; y < size; y++) {
      let x = 0;
      while (x < size) {
        if (isBridgeAt(x, y)) {
          const startX = x;
          while (x < size && isBridgeAt(x, y)) x++;
          drawCableBridgeSpan(startX, y, 1, 0, x - startX);
        } else {
          x++;
        }
      }
    }

    // Vertical (N-S) bridge spans
    for (let x = 0; x < size; x++) {
      let y = 0;
      while (y < size) {
        if (isBridgeAt(x, y)) {
          const startY = y;
          while (y < size && isBridgeAt(x, y)) y++;
          drawCableBridgeSpan(x, startY, 0, 1, y - startY);
        } else {
          y++;
        }
      }
    }
  }

  // Inter-city highway border portal signs on roads touching map edges
  if (camera.zoom >= 0.45) {
    const links = region.neighborLinks ?? [];
    const linkBySide = new Map(links.map((l) => [l.side, l.targetRegionName]));
    const mid = Math.floor(size / 2);
    const drawEdgeSign = (side: 'N' | 'E' | 'S' | 'W', tx: number, ty: number) => {
      const tile = tiles[ty]?.[tx];
      if (!tile?.road) return;
      const pos = gridToScreen(tx, ty, tile.elevation === 0 ? -0.18 : tile.elevation, camera);
      const label = linkBySide.get(side) ? `→ ${linkBySide.get(side)}` : 'QL liên tỉnh';
      ctx.save();
      ctx.font = `700 ${Math.max(8, Math.round(10 * Math.min(1.2, camera.zoom)))}px sans-serif`;
      const textW = ctx.measureText(label).width;
      const boxW = textW + 10;
      const boxH = 15;
      const bx = pos.x - boxW / 2;
      const by = pos.y - 24 * Math.min(1.2, camera.zoom);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(pos.x, by + boxH);
      ctx.stroke();
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pos.x, by + boxH / 2 + 0.5);
      ctx.restore();
    };
    for (let i = 0; i < size; i++) {
      if (tiles[0]?.[i]?.road && (i === mid || linkBySide.has('N') || i % 8 === 0)) {
        drawEdgeSign('N', i, 0);
      }
      if (tiles[size - 1]?.[i]?.road && (i === mid || linkBySide.has('S') || i % 8 === 0)) {
        drawEdgeSign('S', i, size - 1);
      }
      if (tiles[i]?.[0]?.road && (i === mid || linkBySide.has('W') || i % 8 === 0)) {
        drawEdgeSign('W', 0, i);
      }
      if (tiles[i]?.[size - 1]?.road && (i === mid || linkBySide.has('E') || i % 8 === 0)) {
        drawEdgeSign('E', size - 1, i);
      }
    }
  }

  // Placement / Bulldoze / Move preview overlay drawn on top for instant clarity.
  if (preview && preview.tiles.length > 0) {
    const zoom = camera.zoom;
    const hw = HALF_W * zoom;
    const hh = HALF_H * zoom;
    const isBulldoze = Boolean(options.isBulldozePreview);
    const fill = isBulldoze
      ? preview.valid
        ? 'rgba(239, 68, 68, 0.42)'
        : 'rgba(148, 163, 184, 0.25)'
      : preview.valid
        ? 'rgba(34, 197, 94, 0.36)'
        : 'rgba(239, 68, 68, 0.42)';
    const stroke = isBulldoze
      ? preview.valid
        ? '#f87171'
        : '#cbd5e1'
      : preview.valid
        ? '#4ade80'
        : '#f87171';

    for (const pos of preview.tiles) {
      if (pos.y < 0 || pos.y >= size || pos.x < 0 || pos.x >= size) continue;
      const tile = tiles[pos.y][pos.x];
      const drawElev = tile.elevation === 0 ? -0.18 : tile.elevation;
      const c = gridToScreen(pos.x, pos.y, drawElev, camera);
      drawDiamondPath(ctx, c.x, c.y, hw - 0.5, hh - 0.5);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.8, 2.4 * zoom);
      ctx.stroke();
    }
  }

  // Translucent ghost sprite when dragging a Structure during Quick Edit move
  if (options.ghostStructure) {
    const g = options.ghostStructure;
    drawStructureSprite(ctx, g, tiles, camera, {
      lifted: true,
      alpha: g.valid ? 0.72 : 0.42,
      biome: biome.id,
    });
  }

  // Tropical rain streaks, overcast tint, and brief storm lightning
  drawWeatherAtmosphere(ctx, width, height, weatherType, weatherIntensity, options.timeSec);

  // Long-press 450ms radial progress ring around the cursor
  if (options.longPressIndicator) {
    const { x, y, progress, canMove } = options.longPressIndicator;
    const clamped = Math.max(0, Math.min(1, progress));
    const radius = 24;
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + clamped * Math.PI * 2;

    ctx.save();
    // Subtle dark backing disk
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.stroke();

    // Progress arc
    ctx.beginPath();
    ctx.arc(x, y, radius, startAngle, endAngle);
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = canMove ? '#4ade80' : '#f87171';
    ctx.stroke();

    // Center dot
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = canMove ? '#bbf7d0' : '#fecaca';
    ctx.fill();
    ctx.restore();
  }

  // Silence unused import lint if anchorKey is only used for future lookups
  void anchorKey;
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
