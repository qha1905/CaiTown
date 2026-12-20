import type {
  RegionState,
  RoadType,
  Tile,
  Vehicle,
  VehicleType,
  WeatherType,
} from '../types/city';
import { isInBounds } from './autoTiling';
import { FLOOD_THRESHOLD, SEVERE_FLOOD_THRESHOLD } from './weather';

export const TRAFFIC_JAM_THRESHOLD = 65;
export const MAX_VEHICLES = 72;

const ORTHO_DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

interface VehicleSpec {
  baseSpeed: number;
  trafficWeight: number;
  colors: string[];
  laneOffset: number;
}

export const VEHICLE_SPECS: Record<VehicleType, VehicleSpec> = {
  motorbike: {
    baseSpeed: 2.35,
    trafficWeight: 12,
    colors: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#e2e8f0', '#ec4899'],
    laneOffset: 0.24,
  },
  car: {
    baseSpeed: 1.95,
    trafficWeight: 22,
    colors: ['#f8fafc', '#94a3b8', '#1e293b', '#38bdf8', '#dc2626', '#fde047'],
    laneOffset: 0.28,
  },
  bus: {
    baseSpeed: 1.45,
    trafficWeight: 32,
    colors: ['#0284c7', '#16a34a', '#2563eb'],
    laneOffset: 0.3,
  },
  truck: {
    baseSpeed: 1.35,
    trafficWeight: 30,
    colors: ['#d97706', '#64748b', '#0d9488'],
    laneOffset: 0.3,
  },
  fire_truck: {
    baseSpeed: 2.45,
    trafficWeight: 24,
    colors: ['#dc2626'],
    laneOffset: 0.26,
  },
  ambulance: {
    baseSpeed: 2.5,
    trafficWeight: 22,
    colors: ['#f8fafc'],
    laneOffset: 0.26,
  },
};

const ROAD_SPEED_MULTIPLIER: Record<RoadType, number> = {
  dirt: 0.85,
  concrete: 0.95,
  asphalt: 1.0,
  boulevard: 1.12,
  highway: 1.28,
  expressway: 1.4,
};

let vehicleSeq = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getConnectedRoadNeighbors(
  tiles: Tile[][],
  x: number,
  y: number,
): Array<{ x: number; y: number }> {
  const neighbors: Array<{ x: number; y: number }> = [];
  for (const [dx, dy] of ORTHO_DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isInBounds(tiles, nx, ny) && tiles[ny][nx].road) {
      neighbors.push({ x: nx, y: ny });
    }
  }
  return neighbors;
}

export function getRoadTileCoords(tiles: Tile[][]): Array<{ x: number; y: number }> {
  const coords: Array<{ x: number; y: number }> = [];
  const size = tiles.length;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (tiles[y][x].road) {
        coords.push({ x, y });
      }
    }
  }
  return coords;
}

/**
 * Computes effective vehicle speed multiplier from road quality, tropical weather,
 * and tile water accumulation. Rain and flooding visibly slow down traffic.
 */
export function computeVehicleSpeedMultiplier(
  tile: Tile,
  weatherType: WeatherType,
): number {
  const roadMult = tile.road ? ROAD_SPEED_MULTIPLIER[tile.road.type] : 1;
  const weatherMult = weatherType === 'storm' ? 0.5 : weatherType === 'rain' ? 0.7 : 1.0;
  const floodMult =
    tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
      ? 0.3
      : tile.waterAccumulation >= FLOOD_THRESHOLD
        ? 0.55
        : 1.0;

  return clamp(roadMult * weatherMult * floodMult, 0.16, 1.4);
}

/**
 * Desired active vehicle count scaled by population and commercial/industrial density.
 */
export function getDesiredVehicleCount(
  region: RegionState,
  roadCount?: number,
): number {
  const totalRoads = roadCount ?? getRoadTileCoords(region.tiles).length;
  if (totalRoads < 2) return 0;

  let commercialCount = 0;
  let industrialCount = 0;
  for (const st of Object.values(region.structures)) {
    if (st.isManual) continue;
    const lvl = st.level ?? 1;
    if (st.defId.startsWith('zone_com_')) commercialCount += lvl;
    else if (st.defId.startsWith('zone_ind_')) industrialCount += lvl;
  }

  const fromPop = Math.floor(region.population / 14);
  const fromCommerce = Math.floor(commercialCount * 1.4 + industrialCount * 0.9);
  const base = Math.max(0, fromPop + fromCommerce);

  // Allow a small trickle of motorbikes once roads exist even before high population
  const desired = base > 0 ? base : totalRoads >= 4 ? Math.min(3, Math.floor(totalRoads / 3)) : 0;
  return Math.min(MAX_VEHICLES, Math.min(desired, Math.max(2, totalRoads * 2)));
}

/**
 * Picks a Vietnamese vehicle type with motorbikes forming the clear majority (~62%).
 */
export function pickVehicleType(
  rng: () => number = Math.random,
  hasFireStation = false,
  hasHealthService = false,
): VehicleType {
  const roll = rng();
  const fireWeight = hasFireStation ? 0.05 : 0.025;
  const ambulanceWeight = hasHealthService ? 0.05 : 0.025;
  const motorbikeCutoff = 0.62;
  const carCutoff = motorbikeCutoff + 0.18;
  const busCutoff = carCutoff + 0.06;
  const truckCutoff = busCutoff + 0.04;
  const fireCutoff = truckCutoff + fireWeight;
  const ambulanceCutoff = fireCutoff + ambulanceWeight;

  if (roll < motorbikeCutoff) return 'motorbike';
  if (roll < carCutoff) return 'car';
  if (roll < busCutoff) return 'bus';
  if (roll < truckCutoff) return 'truck';
  if (roll < fireCutoff) return 'fire_truck';
  if (roll < ambulanceCutoff) return 'ambulance';
  return 'motorbike';
}

export function spawnVehicle(
  region: RegionState,
  roadCoords: Array<{ x: number; y: number }>,
  rng: () => number = Math.random,
): Vehicle | null {
  if (roadCoords.length < 2) return null;

  const structures = Object.values(region.structures);
  const hasFireStation = structures.some((s) => s.defId === 'fire_station' && !s.damaged);
  const hasHealthService = structures.some(
    (s) => (s.defId === 'clinic' || s.defId === 'hospital') && !s.damaged,
  );

  // Pick a random road tile that has at least one connected road neighbor
  for (let attempt = 0; attempt < 10; attempt++) {
    const start = roadCoords[Math.floor(rng() * roadCoords.length)];
    const neighbors = getConnectedRoadNeighbors(region.tiles, start.x, start.y);
    if (neighbors.length === 0) continue;

    const next = neighbors[Math.floor(rng() * neighbors.length)];
    const type = pickVehicleType(rng, hasFireStation, hasHealthService);
    const spec = VEHICLE_SPECS[type];
    const color = spec.colors[Math.floor(rng() * spec.colors.length)];
    const tile = region.tiles[start.y][start.x];
    const weatherType: WeatherType = region.weather?.current ?? 'sunny';
    const baseSpeed = spec.baseSpeed * (0.9 + rng() * 0.22);

    return {
      id: `veh_${vehicleSeq++}`,
      type,
      tileX: start.x,
      tileY: start.y,
      nextX: next.x,
      nextY: next.y,
      prevX: start.x,
      prevY: start.y,
      progress: rng() * 0.5,
      baseSpeed,
      currentSpeed: baseSpeed * computeVehicleSpeedMultiplier(tile, weatherType),
      color,
      laneOffset: spec.laneOffset * (type === 'motorbike' ? 0.75 + rng() * 0.55 : 1),
    };
  }

  return null;
}

/**
 * Recomputes `tile.trafficLoad` (0..100) on all Road tiles based on active vehicles
 * and local congestion pressure during rain/flooding.
 */
export function updateTrafficLoadFromVehicles(
  region: RegionState,
  vehicles: Vehicle[],
): void {
  const tiles = region.tiles;
  const size = tiles.length;
  const weatherType: WeatherType = region.weather?.current ?? 'sunny';
  const weatherCongestionMult =
    weatherType === 'storm' ? 1.3 : weatherType === 'rain' ? 1.15 : 1.0;

  // Count vehicle weight per road tile for a subtle live nudge without strobe spikes.
  const vehicleWeight = new Float32Array(size * size);
  for (const v of vehicles) {
    if (v.tileX >= 0 && v.tileX < size && v.tileY >= 0 && v.tileY < size) {
      vehicleWeight[v.tileY * size + v.tileX] += VEHICLE_SPECS[v.type].trafficWeight;
    }
  }

  // Public transit stations reduce nearby congestion pressure within their service radius.
  const transitRelief = new Float32Array(size * size);
  const TRANSIT_RELIEF: Record<string, { radius: number; relief: number }> = {
    traffic_light: { radius: 3, relief: 0.22 },
    roundabout_vn: { radius: 6, relief: 0.35 },
    bus_stop: { radius: 4, relief: 0.16 },
    bus_station: { radius: 7, relief: 0.28 },
    train_station: { radius: 8, relief: 0.3 },
    metro_station: { radius: 10, relief: 0.42 },
  };
  for (const st of Object.values(region.structures)) {
    const spec = TRANSIT_RELIEF[st.defId];
    if (!spec) continue;
    const eff = st.damaged ? spec.relief * 0.5 : spec.relief;
    const cx = st.originX + (st.width - 1) / 2;
    const cy = st.originY + (st.height - 1) / 2;
    const minX = Math.max(0, Math.floor(cx - spec.radius));
    const maxX = Math.min(size - 1, Math.ceil(cx + spec.radius));
    const minY = Math.max(0, Math.floor(cy - spec.radius));
    const maxY = Math.min(size - 1, Math.ceil(cy + spec.radius));
    const rSq = spec.radius * spec.radius + 0.01;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= rSq) {
          transitRelief[y * size + x] = Math.min(0.65, transitRelief[y * size + x] + eff);
        }
      }
    }
  }

  // Inline traffic lights placed directly on road tiles regulate intersections and reduce jams.
  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      if (!tiles[ty][tx].road?.hasTrafficLight) continue;
      const radius = 3;
      const rSq = radius * radius + 0.01;
      const minX = Math.max(0, tx - radius);
      const maxX = Math.min(size - 1, tx + radius);
      const minY = Math.max(0, ty - radius);
      const maxY = Math.min(size - 1, ty + radius);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const dx = x - tx;
          const dy = y - ty;
          if (dx * dx + dy * dy <= rSq) {
            transitRelief[y * size + x] = Math.min(0.65, transitRelief[y * size + x] + 0.3);
          }
        }
      }
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[y][x];
      if (!tile.road) {
        if (tile.trafficLoad !== undefined) {
          tile.trafficLoad = 0;
        }
        continue;
      }

      // Measure stable local traffic pressure: nearby buildings (radius 2) + intersection degree.
      let nearbyLoad = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const neighbor = tiles[ny][nx];
          if (neighbor.structureAnchor) {
            const dist = Math.abs(dx) + Math.abs(dy);
            const weight = dist <= 1 ? 6.5 : 2.6;
            const st = region.structures[`${neighbor.structureAnchor.x},${neighbor.structureAnchor.y}`];
            const levelMult = st?.level ? 0.75 + st.level * 0.35 : 1.0;
            nearbyLoad += weight * levelMult;
          }
        }
      }

      let roadNeighbors = 0;
      if (tiles[y - 1]?.[x]?.road) roadNeighbors += 1;
      if (tiles[y + 1]?.[x]?.road) roadNeighbors += 1;
      if (tiles[y]?.[x - 1]?.road) roadNeighbors += 1;
      if (tiles[y]?.[x + 1]?.road) roadNeighbors += 1;
      const intersectionBonus = roadNeighbors >= 4 ? 14 : roadNeighbors === 3 ? 7 : 0;

      const floodMult =
        tile.waterAccumulation >= SEVERE_FLOOD_THRESHOLD
          ? 1.45
          : tile.waterAccumulation >= FLOOD_THRESHOLD
            ? 1.22
            : 1.0;

      const laneCap =
        tile.road.type === 'expressway'
          ? 0.42
          : tile.road.type === 'highway'
            ? 0.52
            : tile.road.type === 'boulevard'
              ? 0.66
              : tile.road.type === 'asphalt'
                ? 0.88
                : 1.12;

      const liveNudge = Math.min(8, vehicleWeight[y * size + x] * 0.45);
      const reliefMult = 1 - transitRelief[y * size + x];
      const targetLoad = clamp(
        (nearbyLoad + intersectionBonus + liveNudge) *
          weatherCongestionMult *
          floodMult *
          laneCap *
          reliefMult,
        0,
        100,
      );

      // Gentle exponential smoothing keeps congested red segments steady in place.
      const prev = tile.trafficLoad ?? 0;
      const blended = prev === 0 ? targetLoad * 0.35 : prev * 0.92 + targetLoad * 0.08;
      tile.trafficLoad = clamp(Math.round(blended * 100) / 100, 0, 100);
    }
  }
}

/**
 * Advances all active vehicles along the connected Road graph, spawns/trims vehicles
 * toward the city's desired density, and updates road `trafficLoad`.
 */
export function stepVehicles(
  vehicles: Vehicle[],
  region: RegionState,
  dtSec: number,
  rng: () => number = Math.random,
): Vehicle[] {
  const tiles = region.tiles;
  const weatherType: WeatherType = region.weather?.current ?? 'sunny';
  const roadCoords = getRoadTileCoords(tiles);
  const nextVehicles: Vehicle[] = [];

  for (const v of vehicles) {
    const curTile = tiles[v.tileY]?.[v.tileX];
    const nextTile = tiles[v.nextY]?.[v.nextX];
    if (!curTile?.road || !nextTile?.road) continue;

    const speedMult = computeVehicleSpeedMultiplier(curTile, weatherType);
    v.currentSpeed = v.baseSpeed * speedMult;
    v.progress += v.currentSpeed * dtSec;

    if (v.progress >= 1) {
      v.progress -= Math.floor(v.progress);
      const arrivedX = v.nextX;
      const arrivedY = v.nextY;
      const cameFromX = v.tileX;
      const cameFromY = v.tileY;

      const neighbors = getConnectedRoadNeighbors(tiles, arrivedX, arrivedY);
      if (neighbors.length === 0) continue;

      // Prefer continuing forward rather than immediate U-turn unless at a dead end
      const forward = neighbors.filter((n) => !(n.x === cameFromX && n.y === cameFromY));
      const pool = forward.length > 0 ? forward : neighbors;
      const chosen = pool[Math.floor(rng() * pool.length)];

      v.prevX = cameFromX;
      v.prevY = cameFromY;
      v.tileX = arrivedX;
      v.tileY = arrivedY;
      v.nextX = chosen.x;
      v.nextY = chosen.y;
    }

    nextVehicles.push(v);
  }

  const desired = getDesiredVehicleCount(region, roadCoords.length);
  if (nextVehicles.length > desired) {
    nextVehicles.length = desired;
  } else {
    let spawnsThisTick = Math.min(2, desired - nextVehicles.length);
    while (spawnsThisTick > 0) {
      const created = spawnVehicle(region, roadCoords, rng);
      if (!created) break;
      nextVehicles.push(created);
      spawnsThisTick -= 1;
    }
  }

  updateTrafficLoadFromVehicles(region, nextVehicles);
  return nextVehicles;
}
