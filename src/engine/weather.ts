import { getStructureDefinition } from '../data/catalog';
import type {
  BiomeId,
  RegionState,
  StructureData,
  Tile,
  WeatherState,
  WeatherType,
} from '../types/city';
import { isInBounds, isWaterfrontTile } from './autoTiling';
import { anchorKey, type ActionResult } from './cityActions';

export const FLOOD_THRESHOLD = 0.35;
export const SEVERE_FLOOD_THRESHOLD = 0.65;
export const WATER_MAX = 1.0;

/** Repair cost ratio relative to build cost (within 15–20% spec range). */
export const REPAIR_COST_RATIO = 0.18;

const ZONE_BUILDING_REPAIR_BASE_COST: Record<number, number> = {
  1: 200,
  2: 450,
  3: 900,
};

const ORTHO_DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

const FLOOD_MITIGATION_BY_DEF: Record<string, number> = {
  pump_station: 0.18,
  retention_lake: 0.14,
  lotus_park: 0.08,
  park_small: 0.06,
};

const WEATHER_INTENSITY: Record<WeatherType, number> = {
  sunny: 0,
  rain: 0.65,
  storm: 1,
};

const BIOME_RAIN_BIAS: Record<BiomeId, { rain: number; storm: number }> = {
  bac_bo: { rain: 0.34, storm: 0.1 },
  mien_tay: { rain: 0.42, storm: 0.12 },
  ven_song: { rain: 0.38, storm: 0.12 },
  mien_trung: { rain: 0.36, storm: 0.18 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getWeatherLabel(type: WeatherType): string {
  switch (type) {
    case 'sunny':
      return 'Nắng ráo';
    case 'rain':
      return 'Mưa rào';
    case 'storm':
      return 'Bão nhiệt đới';
  }
}

export function getWeatherIcon(type: WeatherType): string {
  switch (type) {
    case 'sunny':
      return '☀️';
    case 'rain':
      return '🌧️';
    case 'storm':
      return '⛈️';
  }
}

export function getWeatherDuration(type: WeatherType, rng: () => number = Math.random): number {
  if (type === 'sunny') return 3 + Math.floor(rng() * 3); // 3-5 days
  if (type === 'rain') return 2 + Math.floor(rng() * 2); // 2-3 days
  return 1 + Math.floor(rng() * 2); // 1-2 days
}

export function getWeatherIntensity(type: WeatherType): number {
  return WEATHER_INTENSITY[type];
}

export function pickNextWeather(
  current: WeatherType,
  biome: BiomeId,
  stormsEnabled: boolean,
  rng: () => number = Math.random,
): WeatherType {
  const bias = BIOME_RAIN_BIAS[biome] ?? { rain: 0.36, storm: 0.12 };
  const roll = rng();

  if (current === 'storm') {
    // After a storm, transition down to rain or sunny
    return roll < 0.55 ? 'rain' : 'sunny';
  }

  if (current === 'rain') {
    if (stormsEnabled && roll < bias.storm + 0.08) {
      return 'storm';
    }
    return roll < 0.45 ? 'sunny' : 'rain';
  }

  // Sunny -> mostly sunny or rain; rarely jump straight to storm if storms enabled
  if (stormsEnabled && roll < bias.storm * 0.45) {
    return 'storm';
  }
  if (roll < bias.storm * 0.45 + bias.rain) {
    return 'rain';
  }
  return 'sunny';
}

export function createInitialWeather(
  biome: BiomeId = 'ven_song',
  rng: () => number = Math.random,
): WeatherState {
  const forecast: WeatherType[] = [];
  let prev: WeatherType = 'sunny';
  for (let i = 0; i < 3; i++) {
    const next: WeatherType = i === 0 ? 'rain' : pickNextWeather(prev, biome, true, rng);
    forecast.push(next);
    prev = next;
  }
  return {
    current: 'sunny',
    forecast,
    daysRemaining: 3,
    highTide: false,
    intensity: 0,
  };
}

export function ensureWeatherState(region: RegionState): WeatherState {
  if (!region.weather) {
    region.weather = createInitialWeather(region.biome);
  }
  return region.weather;
}

export function isFloodedTile(tile: Tile): boolean {
  return tile.elevation > 0 && tile.waterAccumulation >= FLOOD_THRESHOLD;
}

export function isSeverelyFloodedTile(tile: Tile): boolean {
  return tile.elevation > 0 && tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD;
}

export interface WeatherAdvanceResult {
  weatherChanged: boolean;
  stormStarted: boolean;
  current: WeatherType;
}

/**
 * Advances the tropical weather cycle by one game day.
 * When `daysRemaining` hits 0, shifts the forecast queue and computes tide state.
 */
export function advanceWeatherDay(
  region: RegionState,
  rng: () => number = Math.random,
  stormsEnabled = true,
): WeatherAdvanceResult {
  const weather = ensureWeatherState(region);
  weather.daysRemaining -= 1;

  if (weather.daysRemaining > 0) {
    // High tide can pulse during rain/storm days on river/coastal biomes
    if (weather.current === 'storm') {
      weather.highTide = true;
    }
    return {
      weatherChanged: false,
      stormStarted: false,
      current: weather.current,
    };
  }

  const prev = weather.current;
  const next = weather.forecast.shift() ?? pickNextWeather(prev, region.biome, stormsEnabled, rng);
  const tailSource = weather.forecast[weather.forecast.length - 1] ?? next;
  weather.forecast.push(pickNextWeather(tailSource, region.biome, stormsEnabled, rng));

  weather.current = next;
  weather.daysRemaining = getWeatherDuration(next, rng);
  weather.intensity = getWeatherIntensity(next);

  const highTideChance =
    next === 'storm' ? 0.9 : next === 'rain' ? (region.biome === 'mien_tay' ? 0.45 : 0.25) : 0.1;
  weather.highTide = rng() < highTideChance;

  return {
    weatherChanged: next !== prev,
    stormStarted: next === 'storm' && prev !== 'storm',
    current: next,
  };
}

function isNearWater(tiles: Tile[][], x: number, y: number, radius: number): boolean {
  const size = tiles.length;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (tiles[ny][nx].elevation === 0) return true;
    }
  }
  return false;
}

function hasNearbyEmbankment(tiles: Tile[][], x: number, y: number, radius: number): boolean {
  const size = tiles.length;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      if (tiles[ny][nx].embankment) return true;
    }
  }
  return false;
}

/**
 * Updates `tile.waterAccumulation` across all land tiles using the 3-layer flood model:
 * Inflow (rain/storm + high tide + impervious concrete/urbanization) minus drainage
 * (elevation runoff + road inline Drains + Embankments + pump stations/retention lakes/parks).
 */
export function updateWaterAccumulation(region: RegionState): void {
  const tiles = region.tiles;
  const size = tiles.length;
  const weather = ensureWeatherState(region);

  // Precompute active 3rd-layer mitigation bonuses (pump stations, retention lakes, parks).
  const mitigationGrid = new Float32Array(size * size);
  for (const st of Object.values(region.structures)) {
    const baseMitigation = FLOOD_MITIGATION_BY_DEF[st.defId];
    if (!baseMitigation) continue;
    const def = getStructureDefinition(st.defId);
    const radius = def.serviceRadius ?? 4;
    // Damaged flood structures still operate at 50% efficiency.
    const effective = st.damaged ? baseMitigation * 0.5 : baseMitigation;
    const cx = st.originX + (st.width - 1) / 2;
    const cy = st.originY + (st.height - 1) / 2;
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
          mitigationGrid[y * size + x] += effective;
        }
      }
    }
  }

  const rainInflow =
    weather.current === 'storm' ? 0.28 : weather.current === 'rain' ? 0.16 : 0;
  const isWetWeather = rainInflow > 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[y][x];
      if (tile.elevation === 0) {
        tile.waterAccumulation = 0;
        continue;
      }

      let delta = rainInflow;

      // High tide surge along waterfront and adjacent low land
      if (weather.highTide) {
        const waterfront = isWaterfrontTile(tiles, x, y);
        if (waterfront) {
          const baseSurge = tile.elevation === 1 ? 0.14 : tile.elevation === 2 ? 0.05 : 0;
          if (tile.embankment) {
            delta += tile.embankment.level >= 2 ? 0 : baseSurge * 0.15;
          } else {
            delta += baseSurge;
          }
        } else if (tile.elevation === 1 && isNearWater(tiles, x, y, 2)) {
          delta += hasNearbyEmbankment(tiles, x, y, 2) ? 0.01 : 0.04;
        }
      }

      // Impervious concrete / urbanization penalty vs natural green absorption
      if (isWetWeather) {
        const isConcreteRoad = Boolean(tile.road && tile.road.type !== 'dirt');
        const hasBuilding = Boolean(tile.structureAnchor);
        if (isConcreteRoad || hasBuilding) {
          delta += 0.05;
        } else if (!tile.zone) {
          // Undeveloped vegetated land absorbs a bit more rainwater
          delta -= 0.025;
        }
      }

      // Natural elevation runoff (highland drains faster, low land pools longer)
      if (tile.elevation === 1) {
        delta -= 0.02;
      } else if (tile.elevation === 2) {
        delta -= 0.06;
      } else {
        delta -= 0.12;
      }

      // Extra drying evaporation when sunny
      if (weather.current === 'sunny') {
        delta -= 0.08;
      }

      // Layer 1: Road inline Drain (self + immediate orthogonal neighbor benefit)
      if (tile.road) {
        if (tile.road.drainageLevel > 0) {
          delta -= 0.1 * tile.road.drainageLevel;
        }
        if (tile.road.type === 'boulevard') {
          delta -= 0.03;
        }
      }
      for (const [dx, dy] of ORTHO_DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!isInBounds(tiles, nx, ny)) continue;
        const neighbor = tiles[ny][nx];
        if (neighbor.road && neighbor.road.drainageLevel > 0) {
          delta -= 0.04 * neighbor.road.drainageLevel;
        }
      }

      // Layer 2: Embankment structural protection bonus
      if (tile.embankment) {
        delta -= 0.04 * tile.embankment.level;
      }

      // Layer 3: Pump stations, retention lakes, parks
      delta -= mitigationGrid[y * size + x];

      tile.waterAccumulation = clamp(
        Math.round((tile.waterAccumulation + delta) * 1000) / 1000,
        0,
        WATER_MAX,
      );
    }
  }
}

/** Computes repair cost (18% of build cost, within 15–20% range). */
export function getStructureRepairCost(structure: StructureData): number {
  const baseCost =
    structure.paidCost > 0
      ? structure.paidCost
      : (ZONE_BUILDING_REPAIR_BASE_COST[clamp(structure.level ?? 1, 1, 3)] ?? 200);
  return Math.max(10, Math.round(baseCost * REPAIR_COST_RATIO));
}

/**
 * Applies light storm damage (`damaged = true`, 50% efficiency, never deletes structures)
 * to a small fraction of unprotected buildings. Returns 0 immediately when disabled.
 */
export function applyStormDamage(
  region: RegionState,
  stormsEnabled: boolean,
  rng: () => number = Math.random,
): number {
  if (!stormsEnabled) {
    return 0;
  }

  const structures = Object.values(region.structures).filter((s) => !s.damaged);
  if (structures.length === 0) return 0;

  let damagedCount = 0;
  // Cap damage per storm to a gentle percentage of structures so players never feel punished.
  const maxDamage = Math.max(1, Math.ceil(structures.length * 0.2));

  for (const st of structures) {
    if (damagedCount >= maxDamage) break;
    const tile = region.tiles[st.originY]?.[st.originX];
    if (!tile) continue;

    const services = tile.services ?? [];
    const hasFloodProtection = services.includes('flood');
    const hasFireProtection = services.includes('fire');
    const hasEmbankmentNear = hasNearbyEmbankment(region.tiles, st.originX, st.originY, 2);

    let chance = 0.16; // Base vulnerability for unprotected structure
    if (tile.elevation === 3) chance *= 0.65;
    if (hasFloodProtection) chance *= 0.35;
    if (hasFireProtection) chance *= 0.7;
    if (hasEmbankmentNear) chance *= 0.55;
    if (tile.waterAccumulation >= FLOOD_THRESHOLD) chance += 0.1;

    if (rng() < chance) {
      st.damaged = true;
      damagedCount += 1;
    }
  }

  return damagedCount;
}

/** Repairs a single damaged structure on (x, y) for 15–20% of its build cost. */
export function repairStructure(region: RegionState, x: number, y: number): ActionResult {
  if (!isInBounds(region.tiles, x, y)) {
    return { ok: false, reason: 'Ngoài phạm vi bản đồ' };
  }
  const tile = region.tiles[y][x];
  const anchor = tile.structureAnchor ?? { x, y };
  const structure = region.structures[anchorKey(anchor.x, anchor.y)];

  if (!structure) {
    return { ok: false, reason: 'Không tìm thấy công trình tại ô này' };
  }
  if (!structure.damaged) {
    return { ok: false, reason: 'Công trình không bị hư hại' };
  }

  const cost = getStructureRepairCost(structure);
  if (region.budget < cost) {
    return { ok: false, reason: 'Không đủ ngân sách để sửa chữa', cost };
  }

  structure.damaged = false;
  region.budget -= cost;
  region.updatedAt = Date.now();
  return { ok: true, cost };
}

export function getTotalRepairCost(region: RegionState): { count: number; totalCost: number } {
  let count = 0;
  let totalCost = 0;
  for (const st of Object.values(region.structures)) {
    if (st.damaged) {
      count += 1;
      totalCost += getStructureRepairCost(st);
    }
  }
  return { count, totalCost };
}

export function repairAllStructures(region: RegionState): {
  ok: boolean;
  repairedCount: number;
  cost: number;
  reason?: string;
} {
  const damaged = Object.values(region.structures).filter((s) => s.damaged);
  if (damaged.length === 0) {
    return { ok: false, repairedCount: 0, cost: 0, reason: 'Không có công trình nào bị hư hại' };
  }

  let repairedCount = 0;
  let totalSpent = 0;

  for (const st of damaged) {
    const cost = getStructureRepairCost(st);
    if (region.budget < cost) continue;
    st.damaged = false;
    region.budget -= cost;
    totalSpent += cost;
    repairedCount += 1;
  }

  if (repairedCount === 0) {
    return {
      ok: false,
      repairedCount: 0,
      cost: 0,
      reason: 'Không đủ ngân sách để sửa chữa',
    };
  }

  region.updatedAt = Date.now();
  return { ok: true, repairedCount, cost: totalSpent };
}
