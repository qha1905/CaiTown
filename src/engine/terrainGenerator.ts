import { GAME_CONFIG } from '../config/gameConfig';
import type { BiomeId, Elevation, RegionState, TerrainSurface, Tile } from '../types/city';
import { createRng, fbm2D } from './noise';
import { createInitialWeather } from './weather';

function createTile(
  x: number,
  y: number,
  elevation: Elevation,
  surface: TerrainSurface,
  variant: number,
): Tile {
  return {
    x,
    y,
    elevation,
    surface,
    waterAccumulation: elevation === 0 ? 1 : 0,
    variant,
  };
}

function classifyBacBo(x: number, y: number, size: number, seed: number): [Elevation, TerrainSurface] {
  const nx = x / size;
  const ny = y / size;

  // Meandering river near the bottom-left / middle-lower region.
  const riverCenter =
    0.66 + 0.08 * Math.sin(nx * Math.PI * 2.1 + 0.5) + (fbm2D(nx * 2.4, ny * 2.4, seed + 17, 2) - 0.5) * 0.1;
  const distToRiver = Math.abs(ny - riverCenter);

  if (distToRiver < 0.042) return [0, 'river'];
  if (distToRiver < 0.095) return [1, 'alluvial'];

  const height = fbm2D(nx * 3.4, ny * 3.4, seed, 4);
  // Gentle northern hills.
  const northBias = Math.max(0, 0.34 - ny) * 1.1;
  const combined = height + northBias;

  if (combined > 0.72) return [3, 'highland'];
  if (height < 0.28) return [1, 'meadow'];
  return [2, 'grass'];
}

function classifyMienTay(x: number, y: number, size: number, seed: number): [Elevation, TerrainSurface] {
  const nx = x / size;
  const ny = y / size;

  // Main Mekong-like diagonal channel.
  const mainAxis =
    0.5 + 0.1 * Math.sin(nx * Math.PI * 2.0 + 0.3) + (fbm2D(nx * 2.6, ny * 2.6, seed + 5, 2) - 0.5) * 0.08;
  const distMain = Math.abs(ny - mainAxis);

  // Two secondary intersecting canals/branches.
  const branchA =
    0.34 + 0.07 * Math.cos(ny * Math.PI * 2.4) + (fbm2D(nx * 2.5, ny * 2.5, seed + 31, 2) - 0.5) * 0.07;
  const branchB =
    0.72 + 0.06 * Math.sin(ny * Math.PI * 2.2 + 1.4) + (fbm2D(nx * 2.5, ny * 2.5, seed + 61, 2) - 0.5) * 0.07;
  const distBranch = Math.min(Math.abs(nx - branchA), Math.abs(nx - branchB));

  if (distMain < 0.06 || distBranch < 0.036) return [0, 'river'];

  const height = fbm2D(nx * 4.0, ny * 4.0, seed, 4);
  if (distMain < 0.13 || distBranch < 0.085 || height < 0.56) {
    return [1, 'alluvial'];
  }
  if (height > 0.86) {
    return [3, 'highland'];
  }
  return [2, 'grass'];
}

function classifyVenSong(x: number, y: number, size: number, seed: number): [Elevation, TerrainSurface] {
  const nx = x / size;
  const ny = y / size;

  // Wide central S-curve river splitting the map into two balanced halves.
  const riverCenter =
    0.5 +
    0.095 * Math.sin(ny * Math.PI * 1.9 + 0.2) +
    (fbm2D(nx * 2.0, ny * 2.0, seed + 91, 2) - 0.5) * 0.06;
  const distToRiver = Math.abs(nx - riverCenter);

  if (distToRiver < 0.072) return [0, 'river'];
  if (distToRiver < 0.135) return [1, 'alluvial'];

  const height = fbm2D(nx * 3.2, ny * 3.2, seed, 4);
  // Subtle hills toward the outer corners.
  const cornerDist = Math.abs(nx - 0.5) * 1.3;
  if (height + cornerDist * 0.28 > 0.82) return [3, 'highland'];
  return [2, 'grass'];
}

function classifyMienTrung(x: number, y: number, size: number, seed: number): [Elevation, TerrainSurface] {
  const nx = x / size;
  const ny = y / size;

  // Open ocean bay along the lower-right / eastern side (higher nx).
  const noiseCoast = (fbm2D(nx * 3.0, ny * 3.2, seed + 43, 3) - 0.5) * 0.12;
  const coastLine = 0.72 + 0.05 * Math.sin(ny * Math.PI * 1.6) + noiseCoast;

  if (nx > coastLine) return [0, 'deep_water'];
  if (nx > coastLine - 0.085) return [1, 'sand'];

  const height = fbm2D(nx * 3.6, ny * 3.6, seed, 4);
  // Mountain ridge backing the coastal plain on the opposite side.
  const ridgeBias = Math.max(0, 0.34 - nx) * 1.35;
  const combined = height + ridgeBias;

  if (combined > 0.68) return [3, 'highland'];
  if (nx > coastLine - 0.13 && height < 0.42) return [1, 'meadow'];
  return [2, 'grass'];
}

/** Generates a deterministic 48x48 tile grid for the given Vietnamese biome. */
export function generateTerrain(
  biome: BiomeId,
  seed: number,
  size: number = GAME_CONFIG.gridSize,
): Tile[][] {
  const rng = createRng(seed);
  const grid: Tile[][] = [];

  for (let y = 0; y < size; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < size; x++) {
      let result: [Elevation, TerrainSurface];
      switch (biome) {
        case 'bac_bo':
          result = classifyBacBo(x, y, size, seed);
          break;
        case 'mien_tay':
          result = classifyMienTay(x, y, size, seed);
          break;
        case 'ven_song':
          result = classifyVenSong(x, y, size, seed);
          break;
        case 'mien_trung':
          result = classifyMienTrung(x, y, size, seed);
          break;
        case 'dong_bang_lon':
          result = [2, 'grass'];
          break;
      }
      const [elevation, surface] = result;
      row.push(createTile(x, y, elevation, surface, rng()));
    }
    grid.push(row);
  }

  return grid;
}

export function createRegionId(): string {
  return `region_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Creates a brand-new playable Region initialized with 12.000 VND and 48x48 terrain. */
export function createRegion(
  name: string,
  biome: BiomeId,
  seed: number = Math.floor(Math.random() * 1_000_000),
): RegionState {
  const now = Date.now();
  return {
    id: createRegionId(),
    name: name.trim(),
    biome,
    seed,
    createdAt: now,
    updatedAt: now,
    budget: GAME_CONFIG.initialBudget,
    population: 0,
    tier: 1,
    day: 1,
    month: 1,
    year: 2026,
    happiness: 65,
    rci: { residential: 60, commercial: 30, industrial: 40 },
    lastTaxIncome: 0,
    lastUpkeepCost: 0,
    lastNetIncome: 0,
    weather: createInitialWeather(biome, createRng(seed ^ 0x5f3759df)),
    tiles: generateTerrain(biome, seed, GAME_CONFIG.gridSize),
    structures: {},
  };
}

/** Helper returning elevation counts for diagnostics and tests. */
export function countElevationLevels(tiles: Tile[][]): Record<Elevation, number> {
  const counts: Record<Elevation, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  for (const row of tiles) {
    for (const tile of row) {
      counts[tile.elevation] += 1;
    }
  }
  return counts;
}
