import { GAME_CONFIG } from '../config/gameConfig';
import { getStructureDefinition, getZoneBuildingDefId } from '../data/catalog';
import type {
  RciDemand,
  RegionState,
  RoadType,
  ServiceCoverageType,
  StructureData,
  Tile,
  ZoneType,
} from '../types/city';
import { isInBounds } from './autoTiling';
import { anchorKey } from './cityActions';
import {
  advanceWeatherDay,
  applyStormDamage,
  FLOOD_THRESHOLD,
  SEVERE_FLOOD_THRESHOLD,
  updateWaterAccumulation,
} from './weather';

export const POWER_SOURCE_IDS = new Set(['power_substation', 'solar_plant']);
export const WATER_SOURCE_IDS = new Set(['water_tower']);

export const STRUCTURE_SERVICE_TYPES: Record<string, ServiceCoverageType[]> = {
  power_substation: ['power'],
  solar_plant: ['power'],
  water_tower: ['water'],
  pump_station: ['flood'],
  retention_lake: ['flood', 'park'],
  waste_plant: ['waste'],
  park_small: ['park'],
  lotus_park: ['park'],
  traditional_market: ['market'],
  clinic: ['health'],
  hospital: ['health'],
  police_station: ['police'],
  fire_station: ['fire'],
  school: ['education'],
  university: ['education'],
  one_pillar_pagoda: ['landmark', 'park'],
  ben_thanh_market: ['landmark', 'market'],
  dragon_bridge: ['landmark'],
  landmark_81: ['landmark'],
};

export const ROAD_UPKEEP: Record<RoadType, number> = {
  dirt: 1,
  concrete: 2,
  asphalt: 4,
  boulevard: 8,
  highway: 12,
  expressway: 18,
};

export const DRAIN_UPKEEP_PER_LEVEL = 2;

export const STRUCTURE_UPKEEP: Record<string, number> = {
  power_substation: 18,
  solar_plant: 36,
  water_tower: 16,
  pump_station: 20,
  retention_lake: 12,
  waste_plant: 28,
  park_small: 5,
  lotus_park: 12,
  traditional_market: 16,
  clinic: 18,
  police_station: 20,
  fire_station: 22,
  school: 28,
  hospital: 45,
  university: 65,
  one_pillar_pagoda: 15,
  ben_thanh_market: 30,
  dragon_bridge: 35,
  landmark_81: 60,
};

const ZONE_POPULATION: Record<ZoneType, [number, number, number]> = {
  residential: [12, 36, 90],
  commercial: [0, 0, 0],
  industrial: [0, 0, 0],
};

const ZONE_JOBS: Record<ZoneType, [number, number, number]> = {
  residential: [0, 0, 0],
  commercial: [8, 22, 55],
  industrial: [14, 34, 72],
};

const ZONE_BASE_TAX: Record<ZoneType, [number, number, number]> = {
  residential: [18, 45, 95],
  commercial: [28, 68, 145],
  industrial: [24, 58, 125],
};

const INDUSTRIAL_POLLUTION_RADIUS: [number, number, number] = [2, 3, 4];
const INDUSTRIAL_POLLUTION_AMOUNT: [number, number, number] = [18, 32, 48];

const POLLUTION_REDUCTION: Record<string, number> = {
  park_small: 10,
  lotus_park: 18,
  retention_lake: 16,
  waste_plant: 28,
};

const ORTHO_DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

let autoStructureSeq = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function isConductor(tile: Tile): boolean {
  return Boolean(tile.road || tile.zone || tile.structureAnchor);
}

export function hasAdjacentRoad(tiles: Tile[][], x: number, y: number): boolean {
  for (const [dx, dy] of ORTHO_DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isInBounds(tiles, nx, ny) && tiles[ny][nx].road) {
      return true;
    }
  }
  return false;
}

function addServiceTag(tile: Tile, tag: ServiceCoverageType): void {
  if (!tile.services) {
    tile.services = [tag];
    return;
  }
  if (!tile.services.includes(tag)) {
    tile.services.push(tag);
  }
}

function forEachTileInRadius(
  tiles: Tile[][],
  originX: number,
  originY: number,
  width: number,
  height: number,
  radius: number,
  cb: (tile: Tile) => void,
): void {
  const size = tiles.length;
  const cx = originX + (width - 1) / 2;
  const cy = originY + (height - 1) / 2;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(size - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(size - 1, Math.ceil(cy + radius));
  const rSq = radius * radius + 0.01;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= rSq) {
        cb(tiles[y][x]);
      }
    }
  }
}

function propagateUtilityNetwork(
  tiles: Tile[][],
  sources: StructureData[],
  flag: 'hasPower' | 'hasWater',
): void {
  const size = tiles.length;
  const visited = new Uint8Array(size * size);
  const queue: Array<[number, number]> = [];
  const lineField = flag === 'hasPower' ? 'hasPowerLine' : 'hasWaterPipe';

  const isNetConductor = (tile: Tile): boolean =>
    isConductor(tile) || Boolean(tile[lineField]);

  for (const src of sources) {
    if (src.damaged) continue;
    const def = getStructureDefinition(src.defId);
    const radius = def.serviceRadius ?? 6;
    forEachTileInRadius(
      tiles,
      src.originX,
      src.originY,
      src.width,
      src.height,
      radius,
      (tile) => {
        tile[flag] = true;
        const idx = tile.y * size + tile.x;
        if (isNetConductor(tile) && visited[idx] === 0) {
          visited[idx] = 1;
          queue.push([tile.x, tile.y]);
        }
      },
    );
  }

  let head = 0;
  while (head < queue.length) {
    const [cx, cy] = queue[head++];
    const cur = tiles[cy][cx];

    // Water pipes supply water in a 2-tile radius; power lines radiate 1 tile around poles.
    if (flag === 'hasWater' && cur.hasWaterPipe) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!isInBounds(tiles, nx, ny)) continue;
          tiles[ny][nx].hasWater = true;
        }
      }
    } else if (flag === 'hasPower' && cur.hasPowerLine) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!isInBounds(tiles, nx, ny)) continue;
          tiles[ny][nx].hasPower = true;
        }
      }
    }

    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isInBounds(tiles, nx, ny)) continue;
      const neighbor = tiles[ny][nx];
      const idx = ny * size + nx;
      if (isNetConductor(neighbor) && visited[idx] === 0) {
        visited[idx] = 1;
        neighbor[flag] = true;
        queue.push([nx, ny]);
      }
    }
  }
}

/**
 * Recomputes power & water propagation (source radius + BFS along contiguous
 * Road/Zone/Structure tiles), service coverage tags, and pollution levels.
 */
export function recomputeUtilitiesAndServices(region: RegionState): void {
  const tiles = region.tiles;
  const size = tiles.length;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[y][x];
      tile.hasPower = false;
      tile.hasWater = false;
      tile.pollution = 0;
      tile.services = [];
    }
  }

  const structures = Object.values(region.structures);
  const powerSources = structures.filter((s) => POWER_SOURCE_IDS.has(s.defId));
  const waterSources = structures.filter((s) => WATER_SOURCE_IDS.has(s.defId));

  propagateUtilityNetwork(tiles, powerSources, 'hasPower');
  propagateUtilityNetwork(tiles, waterSources, 'hasWater');

  // Service coverage & pollution reduction
  for (const st of structures) {
    if (st.damaged) continue;
    const def = getStructureDefinition(st.defId);
    const serviceTags = STRUCTURE_SERVICE_TYPES[st.defId];
    const reduction = POLLUTION_REDUCTION[st.defId] ?? 0;

    if (def.serviceRadius && (serviceTags || reduction > 0)) {
      forEachTileInRadius(
        tiles,
        st.originX,
        st.originY,
        st.width,
        st.height,
        def.serviceRadius,
        (tile) => {
          if (serviceTags) {
            for (const tag of serviceTags) {
              addServiceTag(tile, tag);
            }
          }
          if (reduction > 0) {
            tile.pollution = (tile.pollution ?? 0) - reduction;
          }
        },
      );
    }

    // Industrial zone buildings emit local pollution
    if (!st.isManual && st.defId.startsWith('zone_ind_')) {
      const lvlIdx = clamp((st.level ?? 1) - 1, 0, 2);
      const radius = INDUSTRIAL_POLLUTION_RADIUS[lvlIdx];
      const amount = INDUSTRIAL_POLLUTION_AMOUNT[lvlIdx];
      forEachTileInRadius(tiles, st.originX, st.originY, 1, 1, radius, (tile) => {
        tile.pollution = (tile.pollution ?? 0) + amount;
      });
    }
  }

  // Also reflect propagated utility status in tile.services for Inspect clarity
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[y][x];
      if (tile.hasPower) addServiceTag(tile, 'power');
      if (tile.hasWater) addServiceTag(tile, 'water');
      tile.pollution = clamp(tile.pollution ?? 0, 0, 100);
    }
  }
}

export function getPopulationFromRegion(region: RegionState): number {
  let pop = 0;
  for (const st of Object.values(region.structures)) {
    if (st.isManual) continue;
    if (st.defId.startsWith('zone_res_')) {
      const lvlIdx = clamp((st.level ?? 1) - 1, 0, 2);
      const basePop = ZONE_POPULATION.residential[lvlIdx];
      pop += st.damaged ? Math.round(basePop * 0.5) : basePop;
    }
  }
  return pop;
}

export function computeRciDemand(region: RegionState): RciDemand {
  let totalResidents = 0;
  let totalComJobs = 0;
  let totalIndJobs = 0;
  let marketBonus = 0;

  for (const st of Object.values(region.structures)) {
    if (st.damaged) continue;
    if (st.defId === 'traditional_market' || st.defId === 'ben_thanh_market') {
      marketBonus += 10;
    }
    if (!st.isManual) {
      const lvlIdx = clamp((st.level ?? 1) - 1, 0, 2);
      if (st.defId.startsWith('zone_res_')) {
        totalResidents += ZONE_POPULATION.residential[lvlIdx];
      } else if (st.defId.startsWith('zone_com_')) {
        totalComJobs += ZONE_JOBS.commercial[lvlIdx];
      } else if (st.defId.startsWith('zone_ind_')) {
        totalIndJobs += ZONE_JOBS.industrial[lvlIdx];
      }
    }
  }

  const happinessBoost = (region.happiness - 50) * 0.4;
  const totalJobs = totalComJobs + totalIndJobs;

  const residential = clamp(
    Math.round(55 + (totalJobs - totalResidents) * 1.1 + happinessBoost),
    -100,
    100,
  );
  const commercial = clamp(
    Math.round(30 + (totalResidents * 0.45 - totalComJobs) * 1.3 + marketBonus + happinessBoost * 0.5),
    -100,
    100,
  );
  const industrial = clamp(
    Math.round(38 + (totalResidents * 0.5 - totalIndJobs) * 1.2 + happinessBoost * 0.3),
    -100,
    100,
  );

  return { residential, commercial, industrial };
}

export function canZoneGrowOrUpgrade(
  region: RegionState,
  tile: Tile,
  rci: RciDemand = region.rci,
): boolean {
  if (!tile.zone || tile.road || tile.elevation === 0) return false;
  if (!hasAdjacentRoad(region.tiles, tile.x, tile.y)) return false;
  if (!tile.hasPower || !tile.hasWater) return false;
  if (rci[tile.zone] <= 0) return false;

  if (!tile.structureAnchor) {
    return true;
  }

  const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
  const st = region.structures[key];
  if (!st || st.isManual || st.damaged) return false;
  const level = st.level ?? 1;
  if (level >= 3) return false;
  if (tile.zone === 'commercial') return false;

  // Upgrading to level 3 requires decent happiness or at least one civic service/park/landmark
  if (level === 2) {
    const services = tile.services ?? [];
    const hasCivic = services.some((s) =>
      ['police', 'fire', 'health', 'education', 'park', 'landmark', 'market'].includes(s),
    );
    return region.happiness >= 55 || hasCivic;
  }

  return true;
}

function getZoneClusterSize(
  tiles: Tile[][],
  startX: number,
  startY: number,
  zone: ZoneType,
  cap = 24,
): number {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  const visited = new Set<string>();
  const queue: Array<[number, number]> = [[startX, startY]];
  visited.add(`${startX},${startY}`);

  let count = 0;
  while (queue.length > 0 && count < cap) {
    const [x, y] = queue.shift()!;
    count += 1;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nKey = `${nx},${ny}`;
      if (visited.has(nKey)) continue;
      if (tiles[ny]?.[nx]?.zone === zone) {
        visited.add(nKey);
        queue.push([nx, ny]);
      }
    }
  }
  return count;
}

function canMergeCommercialRect(
  region: RegionState,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const height = region.tiles.length;
  const width = region.tiles[0]?.length ?? 0;
  if (x + w > width || y + h > height) return false;

  const targetArea = w * h;
  let hasRoadTouch = false;

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tile = region.tiles[y + dy]?.[x + dx];
      if (!tile || tile.zone !== 'commercial' || tile.road || tile.elevation === 0) return false;
      if (!tile.hasPower || !tile.hasWater) return false;
      if (hasAdjacentRoad(region.tiles, tile.x, tile.y)) hasRoadTouch = true;

      if (tile.structureAnchor) {
        const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
        const st = region.structures[key];
        if (!st || st.isManual || st.damaged) return false;
        // Never break apart a structure that is already equal or larger than this target lot
        if (st.width * st.height >= targetArea) return false;
      }
    }
  }

  return hasRoadTouch;
}

function mergeCommercialRect(
  region: RegionState,
  x: number,
  y: number,
  w: number,
  h: number,
  defId: string,
  level: 1 | 2 | 3,
): void {
  // Remove old smaller auto structures occupying this footprint
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tile = region.tiles[y + dy]?.[x + dx];
      if (!tile?.structureAnchor) continue;
      const oldKey = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
      const oldSt = region.structures[oldKey];
      if (oldSt && !oldSt.isManual) {
        // Clear any leftover anchors referencing this removed structure
        for (let oy = 0; oy < oldSt.height; oy++) {
          for (let ox = 0; ox < oldSt.width; ox++) {
            const ot = region.tiles[oldSt.originY + oy]?.[oldSt.originX + ox];
            if (ot) ot.structureAnchor = undefined;
          }
        }
        delete region.structures[oldKey];
      }
    }
  }

  const key = anchorKey(x, y);
  region.structures[key] = {
    id: `auto_${autoStructureSeq++}`,
    defId,
    originX: x,
    originY: y,
    width: w,
    height: h,
    paidCost: 0,
    isManual: false,
    level,
  };

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tile = region.tiles[y + dy]?.[x + dx];
      if (tile) tile.structureAnchor = { x, y };
    }
  }
}

function mergeCommercialZones(region: RegionState): number {
  const height = region.tiles.length;
  const width = region.tiles[0]?.length ?? 0;
  let merged = 0;

  // Priority 1: 2x2 Mega-malls (Lotte, Vincom, GO!, Sense City, AEON Mall)
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      if (canMergeCommercialRect(region, x, y, 2, 2)) {
        mergeCommercialRect(region, x, y, 2, 2, 'zone_com_4', 3);
        merged += 1;
      }
    }
  }

  // Priority 2: 1x3 & 3x1 Convenience / Mini-supermarkets (WinMart, GS25, Circle K)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (canMergeCommercialRect(region, x, y, 3, 1)) {
        mergeCommercialRect(region, x, y, 3, 1, 'zone_com_3_3x1', 3);
        merged += 1;
      } else if (canMergeCommercialRect(region, x, y, 1, 3)) {
        mergeCommercialRect(region, x, y, 1, 3, 'zone_com_3_1x3', 3);
        merged += 1;
      }
    }
  }

  // Priority 3: 1x2 & 2x1 Branded Flagships (Highlands Coffee, KFC)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (canMergeCommercialRect(region, x, y, 2, 1)) {
        mergeCommercialRect(region, x, y, 2, 1, 'zone_com_2_2x1', 2);
        merged += 1;
      } else if (canMergeCommercialRect(region, x, y, 1, 2)) {
        mergeCommercialRect(region, x, y, 1, 2, 'zone_com_2_1x2', 2);
        merged += 1;
      }
    }
  }

  return merged;
}

/**
 * Grows eligible empty zones to level 1 and upgrades existing zone buildings
 * up to level 3 when road, power, water, and RCI demand are satisfied.
 */
export function stepZoneGrowth(
  region: RegionState,
  options?: { maxChanges?: number; rng?: () => number },
): number {
  const maxChanges = options?.maxChanges ?? 6;
  const useClusterDensity = !options?.rng;
  const rng = options?.rng ?? Math.random;

  recomputeUtilitiesAndServices(region);
  const rci = computeRciDemand(region);
  region.rci = rci;

  let changed = 0;

  // Merge multi-tile commercial lots into single real buildings (2x2 -> 1x3/3x1 -> 1x2/2x1)
  if (useClusterDensity && rci.commercial > 0) {
    changed += mergeCommercialZones(region);
  }

  const candidates: Tile[] = [];
  for (const row of region.tiles) {
    for (const tile of row) {
      if (canZoneGrowOrUpgrade(region, tile, rci)) {
        candidates.push(tile);
      }
    }
  }

  if (candidates.length === 0) {
    if (changed > 0) {
      recomputeUtilitiesAndServices(region);
      region.rci = computeRciDemand(region);
    }
    region.population = getPopulationFromRegion(region);
    return changed;
  }

  // Deterministic-friendly Fisher-Yates shuffle when custom rng is passed
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const tile of candidates) {
    if (changed >= maxChanges) break;
    const zone = tile.zone!;

    if (!tile.structureAnchor) {
      const defId = getZoneBuildingDefId(zone, 1);
      const key = anchorKey(tile.x, tile.y);
      region.structures[key] = {
        id: `auto_${autoStructureSeq++}`,
        defId,
        originX: tile.x,
        originY: tile.y,
        width: 1,
        height: 1,
        paidCost: 0,
        isManual: false,
        level: 1,
      };
      tile.structureAnchor = { x: tile.x, y: tile.y };
      changed += 1;
    } else {
      const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
      const st = region.structures[key];
      if (!st || st.isManual) continue;
      const currentLevel = st.level ?? 1;
      const nextLevel = clamp(currentLevel + 1, 1, 3) as 1 | 2 | 3;
      if (nextLevel !== st.level) {
        if (useClusterDensity) {
          const clusterSize = getZoneClusterSize(region.tiles, tile.x, tile.y, zone);
          const upgradeChance =
            clusterSize <= 4
              ? currentLevel === 1
                ? 0.22
                : 0.1
              : clusterSize <= 11
                ? currentLevel === 1
                  ? 0.65
                  : 0.3
                : currentLevel === 1
                  ? 0.92
                  : 0.82;
          if (rng() > upgradeChance) continue;
        }
        st.level = nextLevel;
        st.defId = getZoneBuildingDefId(zone, nextLevel);
        changed += 1;
      }
    }
  }

  if (changed > 0) {
    recomputeUtilitiesAndServices(region);
    region.population = getPopulationFromRegion(region);
    region.rci = computeRciDemand(region);
  }
  return changed;
}

export interface TileEconomics {
  taxIncome: number;
  upkeepCost: number;
  netIncome: number;
}

export function computeTileEconomics(region: RegionState, tile: Tile): TileEconomics {
  let taxIncome = 0;
  let upkeepCost = 0;

  if (tile.road) {
    upkeepCost += ROAD_UPKEEP[tile.road.type] + tile.road.drainageLevel * DRAIN_UPKEEP_PER_LEVEL;
  }

  if (tile.structureAnchor) {
    const isOrigin =
      tile.structureAnchor.x === tile.x && tile.structureAnchor.y === tile.y;
    if (isOrigin) {
      const key = anchorKey(tile.x, tile.y);
      const st = region.structures[key];
      if (st) {
        if (st.isManual) {
          upkeepCost += STRUCTURE_UPKEEP[st.defId] ?? 10;
        } else if (tile.zone) {
          const lvlIdx = clamp((st.level ?? 1) - 1, 0, 2);
          const baseTax = ZONE_BASE_TAX[tile.zone][lvlIdx];
          const utilityMult = tile.hasPower && tile.hasWater ? 1 : 0.25;
          const happyMult = 0.75 + (region.happiness / 100) * 0.5;
          const damageMult = st.damaged ? 0.5 : 1;
          const floodMult =
            tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
              ? 0.5
              : tile.waterAccumulation >= FLOOD_THRESHOLD
                ? 0.75
                : 1;
          taxIncome += Math.round(baseTax * utilityMult * happyMult * damageMult * floodMult);
        }
      }
    }
  }

  return {
    taxIncome,
    upkeepCost,
    netIncome: taxIncome - upkeepCost,
  };
}

export interface MonthlyEconomySummary {
  taxIncome: number;
  upkeepCost: number;
  netIncome: number;
  happiness: number;
  population: number;
}

export function computeMonthlyEconomy(region: RegionState): MonthlyEconomySummary {
  let taxIncome = 0;
  let upkeepCost = 0;

  let zoneBuildingCount = 0;
  let happinessAccumulator = 0;
  let unservicedZones = 0;

  for (const row of region.tiles) {
    for (const tile of row) {
      const econ = computeTileEconomics(region, tile);
      taxIncome += econ.taxIncome;
      upkeepCost += econ.upkeepCost;

      if (tile.zone && tile.structureAnchor) {
        const key = anchorKey(tile.structureAnchor.x, tile.structureAnchor.y);
        const st = region.structures[key];
        if (st && !st.isManual) {
          zoneBuildingCount += 1;
          const services = tile.services ?? [];
          let tileHappy = 52;
          if (tile.hasPower) tileHappy += 6;
          else tileHappy -= 18;
          if (tile.hasWater) tileHappy += 6;
          else tileHappy -= 18;
          if (!tile.hasPower || !tile.hasWater) unservicedZones += 1;

          if (services.includes('police')) tileHappy += 8;
          if (services.includes('fire')) tileHappy += 6;
          if (services.includes('health')) tileHappy += 8;
          if (services.includes('education')) tileHappy += 8;
          if (services.includes('park')) tileHappy += 7;
          if (services.includes('landmark')) tileHappy += 12;
          if (services.includes('market')) tileHappy += 5;
          if (st.damaged) tileHappy -= 12;
          if (tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD) tileHappy -= 18;
          else if (tile.waterAccumulation >= FLOOD_THRESHOLD) tileHappy -= 10;

          const pollution = tile.pollution ?? 0;
          if (tile.zone === 'residential') {
            tileHappy -= Math.round(pollution * 0.45);
          } else if (tile.zone === 'commercial') {
            tileHappy -= Math.round(pollution * 0.2);
          }

          happinessAccumulator += clamp(tileHappy, 0, 100);
        }
      }
    }
  }

  let happiness = region.happiness;
  if (zoneBuildingCount > 0) {
    happiness = Math.round(happinessAccumulator / zoneBuildingCount);
  } else {
    // No built zones yet: derive baseline happiness from placed parks/services/landmarks
    let civicBonus = 0;
    for (const st of Object.values(region.structures)) {
      if (!st.isManual || st.damaged) continue;
      const tags = STRUCTURE_SERVICE_TYPES[st.defId] ?? [];
      if (tags.includes('landmark')) civicBonus += 6;
      else if (tags.includes('park') || tags.includes('health') || tags.includes('education')) {
        civicBonus += 4;
      } else if (tags.includes('police') || tags.includes('fire') || tags.includes('market')) {
        civicBonus += 3;
      }
    }
    happiness = clamp(60 + civicBonus, 0, 100);
  }

  // Extra global drag if net income is deeply negative
  const netIncome = taxIncome - upkeepCost;
  if (zoneBuildingCount > 0 && unservicedZones > zoneBuildingCount / 2) {
    happiness = clamp(happiness - 5, 0, 100);
  }

  return {
    taxIncome,
    upkeepCost,
    netIncome,
    happiness,
    population: getPopulationFromRegion(region),
  };
}

/** Runs the end-of-month fiscal & happiness update cycle. */
export function runMonthlyTick(region: RegionState): MonthlyEconomySummary {
  recomputeUtilitiesAndServices(region);
  const summary = computeMonthlyEconomy(region);
  region.budget += summary.netIncome;
  region.happiness = summary.happiness;
  region.population = summary.population;
  region.lastTaxIncome = summary.taxIncome;
  region.lastUpkeepCost = summary.upkeepCost;
  region.lastNetIncome = summary.netIncome;
  region.rci = computeRciDemand(region);
  region.updatedAt = Date.now();
  return summary;
}

/**
 * Advances simulation by one game day. Updates tropical weather, tile water accumulation,
 * optional light storm damage, periodic zone growth, and triggers the monthly economy cycle
 * when wrapping from day 30 to day 1.
 */
export function advanceSimulationDay(
  region: RegionState,
  rng?: () => number,
  options?: { stormsEnabled?: boolean },
): {
  monthEnded: boolean;
  grownCount: number;
  summary?: MonthlyEconomySummary;
  weatherChanged: boolean;
  stormStarted: boolean;
  damagedCount: number;
} {
  region.day = (region.day ?? 1) + 1;
  const stormsEnabled = options?.stormsEnabled ?? true;

  const weatherRes = advanceWeatherDay(region, rng, stormsEnabled);
  updateWaterAccumulation(region);

  let damagedCount = 0;
  if (weatherRes.stormStarted && stormsEnabled) {
    recomputeUtilitiesAndServices(region);
    damagedCount = applyStormDamage(region, true, rng);
    if (damagedCount > 0) {
      region.population = getPopulationFromRegion(region);
    }
  }

  let grownCount = 0;
  // Let zones sprout smoothly every 3 game days
  if (region.day % 3 === 1) {
    grownCount = stepZoneGrowth(region, { maxChanges: 5, rng });
  }

  let monthEnded = false;
  let summary: MonthlyEconomySummary | undefined;

  if (region.day > GAME_CONFIG.daysPerMonth) {
    region.day = 1;
    region.month += 1;
    if (region.month > 12) {
      region.month = 1;
      region.year = (region.year ?? 2026) + 1;
    }
    summary = runMonthlyTick(region);
    monthEnded = true;
  }

  return {
    monthEnded,
    grownCount,
    summary,
    weatherChanged: weatherRes.weatherChanged,
    stormStarted: weatherRes.stormStarted,
    damagedCount,
  };
}
