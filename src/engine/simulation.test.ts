import { describe, expect, it } from 'vitest';
import { createRegion } from './terrainGenerator';
import {
  advanceSimulationDay,
  computeMonthlyEconomy,
  recomputeUtilitiesAndServices,
  runMonthlyTick,
  stepZoneGrowth,
} from './simulation';
import { anchorKey } from './cityActions';
import type { RegionState, StructureData, Tile } from '../types/city';

function createFlatTestRegion(size = 24): RegionState {
  const region = createRegion('Test Town', 'bac_bo', 42);
  const tiles: Tile[][] = [];
  for (let y = 0; y < size; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < size; x++) {
      row.push({
        x,
        y,
        elevation: 2,
        surface: 'grass',
        waterAccumulation: 0,
        variant: 0.5,
      });
    }
    tiles.push(row);
  }
  region.tiles = tiles;
  region.structures = {};
  region.budget = 20000;
  region.happiness = 65;
  region.rci = { residential: 60, commercial: 40, industrial: 40 };
  return region;
}

function addManualStructure(
  region: RegionState,
  defId: string,
  x: number,
  y: number,
  width = 1,
  height = 1,
): StructureData {
  const key = anchorKey(x, y);
  const st: StructureData = {
    id: `manual_${defId}_${x}_${y}`,
    defId,
    originX: x,
    originY: y,
    width,
    height,
    paidCost: 500,
    isManual: true,
  };
  region.structures[key] = st;
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      region.tiles[y + dy][x + dx].structureAnchor = { x, y };
    }
  }
  return st;
}

function addRoadLine(region: RegionState, x1: number, y1: number, x2: number, y2: number) {
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  let x = x1;
  let y = y1;
  while (true) {
    region.tiles[y][x].road = { type: 'asphalt', drainageLevel: 0 };
    if (x === x2 && y === y2) break;
    x += dx;
    y += dy;
  }
}

describe('simulation engine', () => {
  it('propagates power and water from source radius and along contiguous roads/zones', () => {
    const region = createFlatTestRegion(24);

    // Sources at (2, 2) and (2, 3) with radius 6
    addManualStructure(region, 'power_substation', 2, 2);
    addManualStructure(region, 'water_tower', 2, 3);

    // Connect a long road from (3, 2) far beyond radius 6 out to (18, 2)
    addRoadLine(region, 3, 2, 18, 2);

    // Place a zone touching the far end of the road
    region.tiles[3][18].zone = 'residential';

    // Place an isolated zone with no road connection far away
    region.tiles[18][18].zone = 'residential';

    recomputeUtilitiesAndServices(region);

    expect(region.tiles[2][2].hasPower).toBe(true);
    expect(region.tiles[2][2].hasWater).toBe(true);
    // Far tile connected by road receives propagated power and water
    expect(region.tiles[2][18].hasPower).toBe(true);
    expect(region.tiles[2][18].hasWater).toBe(true);
    expect(region.tiles[3][18].hasPower).toBe(true);
    expect(region.tiles[3][18].hasWater).toBe(true);
    // Disconnected far tile has neither
    expect(region.tiles[18][18].hasPower).toBe(false);
    expect(region.tiles[18][18].hasWater).toBe(false);
  });

  it('grows zones and upgrades buildings from level 1 -> 2 -> 3 when road, utilities, and RCI are satisfied', () => {
    const region = createFlatTestRegion(16);

    addManualStructure(region, 'power_substation', 2, 2);
    addManualStructure(region, 'water_tower', 2, 3);
    addManualStructure(region, 'park_small', 5, 5);
    addRoadLine(region, 3, 4, 8, 4);

    // Eligible zone (road + power + water)
    const eligibleTile = region.tiles[5][4];
    eligibleTile.zone = 'residential';

    // Ineligible zone (no adjacent road)
    const noRoadTile = region.tiles[7][4];
    noRoadTile.zone = 'residential';

    const deterministicRng = () => 0.2;

    // Step 1: Empty -> Level 1
    expect(stepZoneGrowth(region, { maxChanges: 5, rng: deterministicRng })).toBe(1);
    const st = region.structures[anchorKey(4, 5)];
    expect(st).toBeDefined();
    expect(st.isManual).toBe(false);
    expect(st.level).toBe(1);
    expect(st.defId).toBe('zone_res_1');
    expect(noRoadTile.structureAnchor).toBeUndefined();
    expect(region.population).toBeGreaterThan(0);

    // Step 2: Level 1 -> Level 2
    expect(stepZoneGrowth(region, { maxChanges: 5, rng: deterministicRng })).toBe(1);
    expect(st.level).toBe(2);
    expect(st.defId).toBe('zone_res_2');

    // Step 3: Level 2 -> Level 3 (has park nearby & happiness >= 55)
    expect(stepZoneGrowth(region, { maxChanges: 5, rng: deterministicRng })).toBe(1);
    expect(st.level).toBe(3);
    expect(st.defId).toBe('zone_res_3');

    // Step 4: Already max level 3, no further upgrades
    expect(stepZoneGrowth(region, { maxChanges: 5, rng: deterministicRng })).toBe(0);
  });

  it('computes monthly taxes, upkeep, budget change, and happiness with services and pollution', () => {
    const region = createFlatTestRegion(20);

    addManualStructure(region, 'power_substation', 2, 2);
    addManualStructure(region, 'water_tower', 2, 3);
    addRoadLine(region, 3, 4, 10, 4);

    // Place a residential zone building level 2
    const resTile = region.tiles[5][4];
    resTile.zone = 'residential';
    region.structures[anchorKey(4, 5)] = {
      id: 'auto_r1',
      defId: 'zone_res_2',
      originX: 4,
      originY: 5,
      width: 1,
      height: 1,
      paidCost: 0,
      isManual: false,
      level: 2,
    };
    resTile.structureAnchor = { x: 4, y: 5 };

    // Baseline economy without civic services
    recomputeUtilitiesAndServices(region);
    const baseline = computeMonthlyEconomy(region);
    expect(baseline.taxIncome).toBeGreaterThan(0);
    expect(baseline.upkeepCost).toBeGreaterThan(0);

    // Add civic services (police, health, park) around the residential tile
    addManualStructure(region, 'police_station', 5, 5);
    addManualStructure(region, 'clinic', 3, 5);
    addManualStructure(region, 'park_small', 4, 6);
    recomputeUtilitiesAndServices(region);
    const withServices = computeMonthlyEconomy(region);
    expect(withServices.happiness).toBeGreaterThan(baseline.happiness);
    expect(withServices.upkeepCost).toBeGreaterThan(baseline.upkeepCost);

    // Add industrial pollution right next to the residential tile
    const indTile = region.tiles[5][3];
    indTile.zone = 'industrial';
    // Move clinic to test pure industrial pollution effect on another tile
    delete region.structures[anchorKey(3, 5)];
    indTile.structureAnchor = { x: 3, y: 5 };
    region.structures[anchorKey(3, 5)] = {
      id: 'auto_i1',
      defId: 'zone_ind_3',
      originX: 3,
      originY: 5,
      width: 1,
      height: 1,
      paidCost: 0,
      isManual: false,
      level: 3,
    };
    recomputeUtilitiesAndServices(region);
    expect(region.tiles[5][4].pollution).toBeGreaterThan(0);

    // Run monthly tick and verify budget mutates by netIncome
    const budgetBefore = region.budget;
    const summary = runMonthlyTick(region);
    expect(region.budget).toBe(budgetBefore + summary.netIncome);
    expect(region.lastNetIncome).toBe(summary.netIncome);
    expect(region.lastTaxIncome).toBe(summary.taxIncome);
    expect(region.lastUpkeepCost).toBe(summary.upkeepCost);
    expect(region.happiness).toBe(summary.happiness);
  });

  it('wraps day 30 -> day 1 of next month and triggers monthly tick', () => {
    const region = createFlatTestRegion(12);
    region.day = 30;
    region.month = 12;
    region.year = 2026;
    addManualStructure(region, 'power_substation', 2, 2);
    const startBudget = region.budget;

    const res = advanceSimulationDay(region);
    expect(res.monthEnded).toBe(true);
    expect(region.day).toBe(1);
    expect(region.month).toBe(1);
    expect(region.year).toBe(2027);
    expect(region.budget).toBe(startBudget + (res.summary?.netIncome ?? 0));
  });
});
