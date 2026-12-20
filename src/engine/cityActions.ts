import {
  DRAIN_UPGRADE,
  EMBANKMENT_DEF,
  getRoadDefinition,
  getStructureDefinition,
  getZoneDefinition,
} from '../data/catalog';
import { isInBounds, isWaterfrontTile } from './autoTiling';
import {
  getUnlockRequirementText,
  isRoadUnlocked,
  isStructureUnlocked,
} from './progression';
import type {
  RegionState,
  RoadType,
  StructureData,
  ToolSelection,
  ZoneType,
} from '../types/city';

export interface ActionResult {
  ok: boolean;
  reason?: string;
  cost?: number;
  refund?: number;
}

export interface PlacementPreview {
  valid: boolean;
  reason?: string;
  tiles: Array<{ x: number; y: number }>;
  cost: number;
  refund: number;
}

export function anchorKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function getRoadPlacementCost(roadType: RoadType, elevation: number): number {
  const def = getRoadDefinition(roadType);
  if (elevation === 0) {
    return Math.round(def.cost * def.bridgeCostMultiplier);
  }
  return def.cost;
}

export function getDrainUpgradeCost(): number {
  return DRAIN_UPGRADE.costPerLevel;
}

function getFootprintTiles(
  originX: number,
  originY: number,
  width: number,
  height: number,
): Array<{ x: number; y: number }> {
  const result: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      result.push({ x: originX + dx, y: originY + dy });
    }
  }
  return result;
}

export function canPlaceRoad(
  region: RegionState,
  x: number,
  y: number,
  roadType: RoadType,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const def = getRoadDefinition(roadType);
  if (!isRoadUnlocked(roadType, region.tier ?? 1)) {
    return {
      ok: false,
      reason: `Chưa mở khóa (${getUnlockRequirementText(def.unlockTier)})`,
    };
  }
  const tile = region.tiles[y][x];
  if (tile.structureAnchor) {
    return { ok: false, reason: 'Đã có công trình tại ô này' };
  }
  if (tile.road?.type === roadType) {
    return { ok: false, reason: 'Ô này đã có loại đường tương tự' };
  }
  const newCost = getRoadPlacementCost(roadType, tile.elevation);
  const oldRefund = tile.road
    ? Math.floor(getRoadPlacementCost(tile.road.type, tile.elevation) * 0.5)
    : 0;
  const cost = Math.max(0, newCost - oldRefund);
  if (region.budget < cost) {
    return { ok: false, reason: 'Không đủ ngân sách', cost };
  }
  return { ok: true, cost };
}

export function canPlaceBridge(
  region: RegionState,
  x: number,
  y: number,
  roadType: RoadType,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.elevation !== 0) {
    return { ok: false, reason: 'Cầu chỉ xây trên mặt nước (độ cao 0)' };
  }
  return canPlaceRoad(region, x, y, roadType);
}

export function placeBridge(
  region: RegionState,
  x: number,
  y: number,
  roadType: RoadType,
): ActionResult {
  const check = canPlaceBridge(region, x, y, roadType);
  if (!check.ok) return check;
  return placeRoad(region, x, y, roadType);
}

export const POWER_LINE_COST = 15;
export const WATER_PIPE_COST = 15;

export function canPlacePowerLine(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.hasPowerLine) {
    return { ok: false, reason: 'Ô này đã có dây điện' };
  }
  if (region.budget < POWER_LINE_COST) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: POWER_LINE_COST };
  }
  return { ok: true, cost: POWER_LINE_COST };
}

export function placePowerLine(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  const check = canPlacePowerLine(region, x, y);
  if (!check.ok) return check;
  region.tiles[y][x].hasPowerLine = true;
  region.budget -= POWER_LINE_COST;
  return { ok: true, cost: POWER_LINE_COST };
}

export function canPlaceWaterPipe(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.hasWaterPipe) {
    return { ok: false, reason: 'Ô này đã có ống nước ngầm' };
  }
  if (region.budget < WATER_PIPE_COST) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: WATER_PIPE_COST };
  }
  return { ok: true, cost: WATER_PIPE_COST };
}

export function placeWaterPipe(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  const check = canPlaceWaterPipe(region, x, y);
  if (!check.ok) return check;
  region.tiles[y][x].hasWaterPipe = true;
  region.budget -= WATER_PIPE_COST;
  return { ok: true, cost: WATER_PIPE_COST };
}

export const CANAL_COST = 50;

export function canDigCanal(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.elevation === 0) {
    return { ok: false, reason: 'Ô này đã là mặt nước' };
  }
  if (tile.structureAnchor) {
    return { ok: false, reason: 'Cần phá dỡ công trình trước khi đào kênh' };
  }
  if (tile.road) {
    return { ok: false, reason: 'Cần xóa đường trước khi đào kênh' };
  }
  if (tile.zone) {
    return { ok: false, reason: 'Cần xóa khu quy hoạch trước khi đào kênh' };
  }
  if (region.budget < CANAL_COST) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: CANAL_COST };
  }
  return { ok: true, cost: CANAL_COST };
}

export function digCanal(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  const check = canDigCanal(region, x, y);
  if (!check.ok) return check;
  const tile = region.tiles[y][x];
  tile.elevation = 0;
  tile.surface = 'river';
  tile.waterAccumulation = 0;
  delete tile.embankment;
  region.budget -= CANAL_COST;
  return { ok: true, cost: CANAL_COST };
}

export function placeRoad(
  region: RegionState,
  x: number,
  y: number,
  roadType: RoadType,
): ActionResult {
  const check = canPlaceRoad(region, x, y, roadType);
  if (!check.ok) return check;
  const tile = region.tiles[y][x];
  const existingDrain = tile.road?.drainageLevel ?? 0;
  tile.road = { type: roadType, drainageLevel: existingDrain };
  // Road replaces any empty zone designation on the same tile.
  if (tile.zone) {
    delete tile.zone;
  }
  const cost = check.cost ?? 0;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function canPlaceDrain(region: RegionState, x: number, y: number): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (!tile.road) {
    return { ok: false, reason: 'Cống chỉ gắn được trực tiếp lên ô Đường' };
  }
  if (tile.road.drainageLevel >= DRAIN_UPGRADE.maxLevel) {
    return { ok: false, reason: 'Cống đã đạt cấp tối đa (Cấp 3)' };
  }
  const cost = getDrainUpgradeCost();
  if (region.budget < cost) {
    return { ok: false, reason: 'Không đủ ngân sách', cost };
  }
  return { ok: true, cost };
}

export function placeDrain(region: RegionState, x: number, y: number): ActionResult {
  const check = canPlaceDrain(region, x, y);
  if (!check.ok) return check;
  const tile = region.tiles[y][x];
  if (!tile.road) return { ok: false, reason: 'Cống chỉ gắn được trực tiếp lên ô Đường' };
  tile.road.drainageLevel = Math.min(
    DRAIN_UPGRADE.maxLevel,
    tile.road.drainageLevel + 1,
  ) as 0 | 1 | 2 | 3;
  const cost = check.cost ?? 0;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function canPlaceEmbankment(region: RegionState, x: number, y: number): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.elevation === 0) {
    return { ok: false, reason: 'Đê bao chỉ đặt trên đất liền ven nước' };
  }
  if (!isWaterfrontTile(region.tiles, x, y)) {
    return { ok: false, reason: 'Phải đặt dọc các ô tiếp giáp sông/biển' };
  }
  if (tile.structureAnchor) {
    return { ok: false, reason: 'Đã có công trình tại ô này' };
  }
  if (tile.embankment) {
    return { ok: false, reason: 'Ô này đã có đê bao' };
  }
  if (region.budget < EMBANKMENT_DEF.cost) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: EMBANKMENT_DEF.cost };
  }
  return { ok: true, cost: EMBANKMENT_DEF.cost };
}

export function placeEmbankment(region: RegionState, x: number, y: number): ActionResult {
  const check = canPlaceEmbankment(region, x, y);
  if (!check.ok) return check;
  const tile = region.tiles[y][x];
  tile.embankment = { level: 1 };
  const cost = check.cost ?? 0;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function canPlaceZone(
  region: RegionState,
  x: number,
  y: number,
  zoneType: ZoneType,
): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  if (tile.elevation === 0) {
    return { ok: false, reason: 'Không thể quy hoạch trên mặt nước' };
  }
  if (tile.road) {
    return { ok: false, reason: 'Ô này đã có đường giao thông' };
  }
  if (tile.structureAnchor) {
    return { ok: false, reason: 'Ô này đã có công trình' };
  }
  if (tile.zone === zoneType) {
    return { ok: false, reason: 'Ô này đã được quy hoạch cùng loại' };
  }
  const def = getZoneDefinition(zoneType);
  if (region.budget < def.cost) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: def.cost };
  }
  return { ok: true, cost: def.cost };
}

export function placeZone(
  region: RegionState,
  x: number,
  y: number,
  zoneType: ZoneType,
): ActionResult {
  const check = canPlaceZone(region, x, y, zoneType);
  if (!check.ok) return check;
  region.tiles[y][x].zone = zoneType;
  const cost = check.cost ?? 0;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function canPlaceStructure(
  region: RegionState,
  originX: number,
  originY: number,
  defId: string,
): ActionResult {
  const def = getStructureDefinition(defId);
  if (!isStructureUnlocked(defId, region.tier ?? 1)) {
    return {
      ok: false,
      reason: `Chưa mở khóa (${getUnlockRequirementText(def.unlockTier)})`,
      cost: def.cost,
    };
  }
  const footprint = getFootprintTiles(originX, originY, def.width, def.height);

  for (const pos of footprint) {
    if (!isInBounds(region.tiles, pos.x, pos.y)) {
      return { ok: false, reason: 'Vượt ngoài ranh giới bản đồ', cost: def.cost };
    }
    const tile = region.tiles[pos.y][pos.x];
    if (tile.elevation === 0 && !def.allowWater) {
      return { ok: false, reason: 'Không thể xây công trình này trên mặt nước', cost: def.cost };
    }
    if (tile.structureAnchor) {
      return { ok: false, reason: 'Va chạm với công trình khác', cost: def.cost };
    }
    if (tile.road) {
      return { ok: false, reason: 'Vướng đường giao thông', cost: def.cost };
    }
    if (tile.embankment) {
      return { ok: false, reason: 'Vướng đê bao ven nước', cost: def.cost };
    }
    if (tile.zone) {
      return { ok: false, reason: 'Vướng khu quy hoạch', cost: def.cost };
    }
  }

  if (defId === 'traffic_light') {
    if (!isInBounds(region.tiles, originX, originY)) {
      return { ok: false, reason: 'Ngoài phạm vi bản đồ', cost: def.cost };
    }
    const tile = region.tiles[originY][originX];
    if (tile.road) {
      if (tile.road.hasTrafficLight) {
        return { ok: false, reason: 'Đoạn đường này đã có đèn tín hiệu', cost: def.cost };
      }
      if (region.budget < def.cost) {
        return { ok: false, reason: 'Không đủ ngân sách', cost: def.cost };
      }
      return { ok: true, cost: def.cost };
    }
  }
  if (region.budget < def.cost) {
    return { ok: false, reason: 'Không đủ ngân sách', cost: def.cost };
  }

  return { ok: true, cost: def.cost };
}

export function placeStructure(
  region: RegionState,
  originX: number,
  originY: number,
  defId: string,
): ActionResult {
  const check = canPlaceStructure(region, originX, originY, defId);
  if (!check.ok) return check;
  const def = getStructureDefinition(defId);
  if (defId === 'traffic_light' && region.tiles[originY]?.[originX]?.road) {
    region.tiles[originY][originX].road!.hasTrafficLight = true;
    region.budget -= def.cost;
    return { ok: true, cost: def.cost };
  }
  const key = anchorKey(originX, originY);
  const area = def.width * def.height;
  const buildDurationMs = area >= 9 ? 6500 : area >= 4 ? 4500 : 2500;
  const structure: StructureData = {
    id: `str_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    defId: def.id,
    originX,
    originY,
    width: def.width,
    height: def.height,
    paidCost: def.cost,
    isManual: true,
    level: 1,
    buildDurationMs,
    buildEndsAt: Date.now() + buildDurationMs,
  };

  region.structures[key] = structure;
  const footprint = getFootprintTiles(originX, originY, def.width, def.height);
  for (const pos of footprint) {
    region.tiles[pos.y][pos.x].structureAnchor = { x: originX, y: originY };
  }

  region.budget -= def.cost;
  region.updatedAt = Date.now();
  return { ok: true, cost: def.cost };
}

export function getBulldozeRefund(region: RegionState, x: number, y: number): {
  refund: number;
  tiles: Array<{ x: number; y: number }>;
  hasTarget: boolean;
} {
  if (!isInBounds(region.tiles, x, y)) {
    return { refund: 0, tiles: [], hasTarget: false };
  }
  const tile = region.tiles[y][x];
  if (tile.structureAnchor) {
    const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
    const structure = region.structures[key];
    if (structure) {
      return {
        refund: Math.floor(structure.paidCost * 0.5),
        tiles: getFootprintTiles(
          structure.originX,
          structure.originY,
          structure.width,
          structure.height,
        ),
        hasTarget: true,
      };
    }
    return { refund: 0, tiles: [{ x, y }], hasTarget: true };
  }
  if (tile.embankment) {
    return {
      refund: Math.floor(EMBANKMENT_DEF.cost * 0.5),
      tiles: [{ x, y }],
      hasTarget: true,
    };
  }
  if (tile.road) {
    const roadCost = getRoadPlacementCost(tile.road.type, tile.elevation);
    const drainCost = tile.road.drainageLevel * DRAIN_UPGRADE.costPerLevel;
    return {
      refund: Math.floor((roadCost + drainCost) * 0.5),
      tiles: [{ x, y }],
      hasTarget: true,
    };
  }
  if (tile.zone) {
    const def = getZoneDefinition(tile.zone);
    return {
      refund: Math.floor(def.cost * 0.5),
      tiles: [{ x, y }],
      hasTarget: true,
    };
  }
  return { refund: 0, tiles: [{ x, y }], hasTarget: false };
}

/**
 * Demolishes whatever sits on (x, y) — clearing the full footprint if it belongs
 * to a multi-tile Structure — and refunds 50% of its build cost.
 */
export function bulldozeTile(region: RegionState, x: number, y: number): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];

  if (tile.structureAnchor) {
    const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
    const structure = region.structures[key];
    let refund = 0;
    if (structure) {
      refund = Math.floor(structure.paidCost * 0.5);
      const footprint = getFootprintTiles(
        structure.originX,
        structure.originY,
        structure.width,
        structure.height,
      );
      for (const pos of footprint) {
        if (isInBounds(region.tiles, pos.x, pos.y)) {
          delete region.tiles[pos.y][pos.x].structureAnchor;
        }
      }
      delete region.structures[key];
    } else {
      delete tile.structureAnchor;
    }
    region.budget += refund;
    region.updatedAt = Date.now();
    return { ok: true, refund };
  }

  if (tile.embankment) {
    const refund = Math.floor(EMBANKMENT_DEF.cost * 0.5);
    delete tile.embankment;
    region.budget += refund;
    region.updatedAt = Date.now();
    return { ok: true, refund };
  }

  if (tile.road) {
    const roadCost = getRoadPlacementCost(tile.road.type, tile.elevation);
    const drainCost = tile.road.drainageLevel * DRAIN_UPGRADE.costPerLevel;
    const refund = Math.floor((roadCost + drainCost) * 0.5);
    delete tile.road;
    region.budget += refund;
    region.updatedAt = Date.now();
    return { ok: true, refund };
  }

  if (tile.zone) {
    const refund = Math.floor(getZoneDefinition(tile.zone).cost * 0.5);
    delete tile.zone;
    region.budget += refund;
    region.updatedAt = Date.now();
    return { ok: true, refund };
  }

  return { ok: false, reason: 'Không có gì để phá dỡ' };
}

export function applyTool(
  region: RegionState,
  tool: ToolSelection,
  x: number,
  y: number,
): ActionResult {
  switch (tool.kind) {
    case 'none':
      return { ok: false };
    case 'inspect':
      return { ok: false };
    case 'bulldoze':
      return bulldozeTile(region, x, y);
    case 'road':
      return placeRoad(region, x, y, tool.roadType);
    case 'bridge':
      return placeBridge(region, x, y, tool.roadType);
    case 'drain':
      return placeDrain(region, x, y);
    case 'power_line':
      return placePowerLine(region, x, y);
    case 'water_pipe':
      return placeWaterPipe(region, x, y);
    case 'canal':
      return digCanal(region, x, y);
    case 'embankment':
      return placeEmbankment(region, x, y);
    case 'zone':
      return placeZone(region, x, y, tool.zoneType);
    case 'structure':
      return placeStructure(region, x, y, tool.defId);
  }
}

export function getPlacementPreview(
  region: RegionState,
  tool: ToolSelection,
  hover: { x: number; y: number } | null,
): PlacementPreview | null {
  if (!hover || tool.kind === 'none' || tool.kind === 'inspect') return null;

  switch (tool.kind) {
    case 'bulldoze': {
      const info = getBulldozeRefund(region, hover.x, hover.y);
      return {
        valid: info.hasTarget,
        tiles: info.tiles,
        cost: 0,
        refund: info.refund,
      };
    }
    case 'road': {
      const res = canPlaceRoad(region, hover.x, hover.y, tool.roadType);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'bridge': {
      const res = canPlaceBridge(region, hover.x, hover.y, tool.roadType);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'drain': {
      const res = canPlaceDrain(region, hover.x, hover.y);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'power_line': {
      const res = canPlacePowerLine(region, hover.x, hover.y);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'water_pipe': {
      const res = canPlaceWaterPipe(region, hover.x, hover.y);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'canal': {
      const res = canDigCanal(region, hover.x, hover.y);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'embankment': {
      const res = canPlaceEmbankment(region, hover.x, hover.y);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'zone': {
      const res = canPlaceZone(region, hover.x, hover.y, tool.zoneType);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: [{ x: hover.x, y: hover.y }],
        cost: res.cost ?? 0,
        refund: 0,
      };
    }
    case 'structure': {
      const def = getStructureDefinition(tool.defId);
      const res = canPlaceStructure(region, hover.x, hover.y, tool.defId);
      return {
        valid: res.ok,
        reason: res.reason,
        tiles: getFootprintTiles(hover.x, hover.y, def.width, def.height),
        cost: res.cost ?? def.cost,
        refund: 0,
      };
    }
  }
}

/**
 * Computes the list of tiles covered when dragging from `start` to `end`:
 * - Line tools (road, bridge, drain, power_line, water_pipe, embankment): straight cardinal line on the longer axis.
 * - Area tools (zone, bulldoze): filled 4-sided rectangle from min..max corners.
 * - Other tools: single tile `[end]`.
 */
export function getDragSelectionTiles(
  tool: ToolSelection,
  start: { x: number; y: number },
  end: { x: number; y: number },
): Array<{ x: number; y: number }> {
  if (
    tool.kind === 'road' ||
    tool.kind === 'bridge' ||
    tool.kind === 'drain' ||
    tool.kind === 'power_line' ||
    tool.kind === 'water_pipe' ||
    tool.kind === 'canal' ||
    tool.kind === 'embankment'
  ) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const result: Array<{ x: number; y: number }> = [];
    if (Math.abs(dx) >= Math.abs(dy)) {
      const step = dx >= 0 ? 1 : -1;
      for (let x = start.x; x !== end.x + step; x += step) {
        result.push({ x, y: start.y });
      }
    } else {
      const step = dy >= 0 ? 1 : -1;
      for (let y = start.y; y !== end.y + step; y += step) {
        result.push({ x: start.x, y });
      }
    }
    return result;
  }

  if (tool.kind === 'zone' || tool.kind === 'bulldoze') {
    const minX = Math.min(start.x, end.x);
    const maxX = Math.max(start.x, end.x);
    const minY = Math.min(start.y, end.y);
    const maxY = Math.max(start.y, end.y);
    const result: Array<{ x: number; y: number }> = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        result.push({ x, y });
      }
    }
    return result;
  }

  return [end];
}

/** Computes aggregated placement preview across a dragged line or rectangle selection. */
export function getMultiTilePlacementPreview(
  region: RegionState,
  tool: ToolSelection,
  tiles: Array<{ x: number; y: number }>,
): PlacementPreview | null {
  if (tiles.length === 0) return null;
  if (tiles.length === 1) {
    return getPlacementPreview(region, tool, tiles[0]);
  }
  let validCount = 0;
  let totalCost = 0;
  let totalRefund = 0;
  for (const coord of tiles) {
    const single = getPlacementPreview(region, tool, coord);
    if (!single) continue;
    if (single.valid) {
      validCount += 1;
      totalCost += single.cost;
      totalRefund += single.refund;
    }
  }
  return {
    valid: validCount > 0,
    reason: validCount === 0 ? 'Không có ô hợp lệ trong vùng chọn' : undefined,
    tiles,
    cost: totalCost,
    refund: totalRefund,
  };
}

export type QuickEditTargetKind =
  | 'structure'
  | 'zone_building'
  | 'road'
  | 'embankment'
  | 'zone';

export interface QuickEditTarget {
  kind: QuickEditTargetKind;
  /** Anchor coordinates for structures, or tile coordinates for single-tile items. */
  x: number;
  y: number;
  label: string;
  canMove: boolean;
  canDelete: boolean;
  moveCost: number;
  deleteRefund: number;
  deleteLabel: string;
  structureAnchor?: { x: number; y: number };
  structureDefId?: string;
  width: number;
  height: number;
  hasDrain?: boolean;
}

export function getStructureMoveCost(structure: StructureData): number {
  return Math.floor(structure.paidCost * 0.1);
}

function getSafeStructureName(defId: string, fallback: string): string {
  try {
    return getStructureDefinition(defId).name;
  } catch {
    return fallback;
  }
}

function getSafeStructureAllowWater(defId: string): boolean {
  try {
    return Boolean(getStructureDefinition(defId).allowWater);
  } catch {
    return false;
  }
}

/**
 * Inspects a tile for Quick Edit Mode (long-press 450ms).
 * Returns null for empty undeveloped tiles.
 */
export function getQuickEditTarget(
  region: RegionState,
  x: number,
  y: number,
): QuickEditTarget | null {
  if (!isInBounds(region.tiles, x, y)) return null;
  const tile = region.tiles[y][x];

  if (tile.structureAnchor) {
    const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
    const structure = region.structures[key];
    if (!structure) return null;

    if (structure.isManual) {
      return {
        kind: 'structure',
        x: structure.originX,
        y: structure.originY,
        label: getSafeStructureName(structure.defId, 'Công trình'),
        canMove: true,
        canDelete: true,
        moveCost: getStructureMoveCost(structure),
        deleteRefund: Math.floor(structure.paidCost * 0.5),
        deleteLabel: 'Xóa',
        structureAnchor: { x: structure.originX, y: structure.originY },
        structureDefId: structure.defId,
        width: structure.width,
        height: structure.height,
      };
    }

    // Zone-grown building: only demolish back to empty/zone tile.
    return {
      kind: 'zone_building',
      x: structure.originX,
      y: structure.originY,
      label: getSafeStructureName(structure.defId, 'Nhà khu quy hoạch'),
      canMove: false,
      canDelete: true,
      moveCost: 0,
      deleteRefund: Math.floor(structure.paidCost * 0.5),
      deleteLabel: 'Phá dỡ',
      structureAnchor: { x: structure.originX, y: structure.originY },
      structureDefId: structure.defId,
      width: structure.width,
      height: structure.height,
    };
  }

  if (tile.road) {
    const roadDef = getRoadDefinition(tile.road.type);
    const roadCost = getRoadPlacementCost(tile.road.type, tile.elevation);
    const drainCost = tile.road.drainageLevel * DRAIN_UPGRADE.costPerLevel;
    const hasDrain = tile.road.drainageLevel > 0;
    return {
      kind: 'road',
      x,
      y,
      label: hasDrain ? `${roadDef.name} (Cống C${tile.road.drainageLevel})` : roadDef.name,
      canMove: false,
      canDelete: true,
      moveCost: 0,
      deleteRefund: Math.floor((roadCost + drainCost) * 0.5),
      deleteLabel: 'Xóa',
      width: 1,
      height: 1,
      hasDrain,
    };
  }

  if (tile.embankment) {
    return {
      kind: 'embankment',
      x,
      y,
      label: EMBANKMENT_DEF.name,
      canMove: false,
      canDelete: true,
      moveCost: 0,
      deleteRefund: Math.floor(EMBANKMENT_DEF.cost * 0.5),
      deleteLabel: 'Xóa',
      width: 1,
      height: 1,
    };
  }

  if (tile.zone) {
    const zoneDef = getZoneDefinition(tile.zone);
    return {
      kind: 'zone',
      x,
      y,
      label: zoneDef.name,
      canMove: false,
      canDelete: true,
      moveCost: 0,
      deleteRefund: Math.floor(zoneDef.cost * 0.5),
      deleteLabel: 'Phá dỡ',
      width: 1,
      height: 1,
    };
  }

  return null;
}

export function canMoveStructure(
  region: RegionState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): ActionResult {
  if (!isInBounds(region.tiles, fromX, fromY)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }

  const fromTile = region.tiles[fromY][fromX];
  const anchor = fromTile.structureAnchor ?? { x: fromX, y: fromY };
  const structure = region.structures[anchorKey(anchor.x, anchor.y)];

  if (!structure) {
    return { ok: false, reason: 'Chỉ có thể di chuyển công trình đặt tay' };
  }
  if (!structure.isManual) {
    return { ok: false, reason: 'Không thể di chuyển nhà trong khu quy hoạch' };
  }

  const cost = getStructureMoveCost(structure);
  if (toX === structure.originX && toY === structure.originY) {
    return { ok: false, reason: 'Chưa thay đổi vị trí', cost: 0 };
  }

  const allowWater = getSafeStructureAllowWater(structure.defId);
  const footprint = getFootprintTiles(toX, toY, structure.width, structure.height);

  for (const pos of footprint) {
    if (!isInBounds(region.tiles, pos.x, pos.y)) {
      return { ok: false, reason: 'Vượt ngoài ranh giới bản đồ', cost };
    }
    const tile = region.tiles[pos.y][pos.x];
    if (tile.elevation === 0 && !allowWater) {
      return { ok: false, reason: 'Không thể di dời công trình này lên mặt nước', cost };
    }
    if (tile.road) {
      return { ok: false, reason: 'Vướng đường giao thông', cost };
    }
    if (tile.embankment) {
      return { ok: false, reason: 'Vướng đê bao ven nước', cost };
    }
    if (tile.zone) {
      return { ok: false, reason: 'Vướng khu quy hoạch', cost };
    }
    // Allow overlapping the structure's own previous footprint while shifting.
    if (
      tile.structureAnchor &&
      (tile.structureAnchor.x !== structure.originX ||
        tile.structureAnchor.y !== structure.originY)
    ) {
      return { ok: false, reason: 'Va chạm với công trình khác', cost };
    }
  }

  if (region.budget < cost) {
    return { ok: false, reason: 'Không đủ ngân sách để di dời (phí 10%)', cost };
  }

  return { ok: true, cost };
}

/**
 * Relocates a manually-placed Structure to a new Anchor Tile (toX, toY),
 * updating all footprint pointers and charging 10% of paidCost.
 */
export function moveStructure(
  region: RegionState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): ActionResult {
  const check = canMoveStructure(region, fromX, fromY, toX, toY);
  if (!check.ok) return check;

  const fromTile = region.tiles[fromY][fromX];
  const oldAnchor = fromTile.structureAnchor ?? { x: fromX, y: fromY };
  const oldKey = anchorKey(oldAnchor.x, oldAnchor.y);
  const structure = region.structures[oldKey];
  if (!structure) {
    return { ok: false, reason: 'Không tìm thấy công trình' };
  }

  const oldFootprint = getFootprintTiles(
    structure.originX,
    structure.originY,
    structure.width,
    structure.height,
  );
  for (const pos of oldFootprint) {
    if (isInBounds(region.tiles, pos.x, pos.y)) {
      delete region.tiles[pos.y][pos.x].structureAnchor;
    }
  }
  delete region.structures[oldKey];

  structure.originX = toX;
  structure.originY = toY;
  region.structures[anchorKey(toX, toY)] = structure;

  const newFootprint = getFootprintTiles(toX, toY, structure.width, structure.height);
  for (const pos of newFootprint) {
    region.tiles[pos.y][pos.x].structureAnchor = { x: toX, y: toY };
  }

  const cost = check.cost ?? 0;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function getMoveStructurePreview(
  region: RegionState,
  fromAnchor: { x: number; y: number },
  hover: { x: number; y: number },
): PlacementPreview | null {
  const structure = region.structures[anchorKey(fromAnchor.x, fromAnchor.y)];
  if (!structure || !structure.isManual) return null;

  const tiles = getFootprintTiles(hover.x, hover.y, structure.width, structure.height);
  if (hover.x === structure.originX && hover.y === structure.originY) {
    return {
      valid: true,
      tiles,
      cost: 0,
      refund: 0,
    };
  }

  const res = canMoveStructure(region, structure.originX, structure.originY, hover.x, hover.y);
  return {
    valid: res.ok,
    reason: res.reason,
    tiles,
    cost: res.cost ?? getStructureMoveCost(structure),
    refund: 0,
  };
}

export function deleteQuickEditTarget(
  region: RegionState,
  x: number,
  y: number,
): ActionResult {
  return bulldozeTile(region, x, y);
}

