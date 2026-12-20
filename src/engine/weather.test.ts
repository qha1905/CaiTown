import { describe, expect, it } from 'vitest';
import type { Elevation, RegionState, Tile } from '../types/city';
import { placeDrain, placeEmbankment, placeRoad, placeStructure } from './cityActions';
import {
  computeMonthlyEconomy,
  computeTileEconomics,
  getPopulationFromRegion,
  recomputeUtilitiesAndServices,
} from './simulation';
import {
  advanceWeatherDay,
  applyStormDamage,
  FLOOD_THRESHOLD,
  getSeasonalProfile,
  getStructureRepairCost,
  getTotalRepairCost,
  getWeatherDuration,
  pickNextWeather,
  repairAllStructures,
  repairStructure,
  updateWaterAccumulation,
} from './weather';

function makeRegion(size = 12, defaultElev: Elevation = 2): RegionState {
  const tiles: Tile[][] = [];
  for (let y = 0; y < size; y++) {
    const row: Tile[] = [];
    for (let x = 0; x < size; x++) {
      row.push({
        x,
        y,
        elevation: defaultElev,
        surface: defaultElev === 0 ? 'river' : defaultElev === 1 ? 'alluvial' : 'grass',
        waterAccumulation: defaultElev === 0 ? 1 : 0,
        variant: 0.5,
      });
    }
    tiles.push(row);
  }

  return {
    id: 'test-weather-region',
    name: 'Test Weather City',
    biome: 'ven_song',
    seed: 123,
    createdAt: 0,
    updatedAt: 0,
    budget: 50000,
    population: 0,
    tier: 5,
    day: 1,
    month: 1,
    year: 2026,
    happiness: 65,
    rci: { residential: 60, commercial: 40, industrial: 40 },
    lastTaxIncome: 0,
    lastUpkeepCost: 0,
    lastNetIncome: 0,
    weather: {
      current: 'rain',
      forecast: ['storm', 'rain', 'sunny'],
      daysRemaining: 2,
      highTide: false,
      intensity: 0.65,
    },
    tiles,
    structures: {},
  };
}

describe('weather & 3-layer flooding', () => {
  it('increases water accumulation sharply on low impervious tiles during storm and high tide', () => {
    const region = makeRegion(10, 2);
    // Waterfront low-elevation strip
    for (let x = 0; x < 10; x++) {
      region.tiles[0][x].elevation = 0;
      region.tiles[0][x].surface = 'river';
      region.tiles[1][x].elevation = 1;
      region.tiles[1][x].surface = 'alluvial';
    }
    // Concretized road on low tile vs grass highland
    placeRoad(region, 4, 1, 'asphalt');
    region.tiles[7][7].elevation = 3;
    region.tiles[7][7].surface = 'highland';

    region.weather = {
      current: 'storm',
      forecast: ['rain', 'sunny', 'sunny'],
      daysRemaining: 2,
      highTide: true,
      intensity: 1,
    };

    updateWaterAccumulation(region);
    const lowConcreteWater = region.tiles[1][4].waterAccumulation;
    const highGrassWater = region.tiles[7][7].waterAccumulation;

    expect(lowConcreteWater).toBeGreaterThan(FLOOD_THRESHOLD);
    expect(lowConcreteWater).toBeGreaterThan(highGrassWater + 0.2);

    // Sunny weather dries accumulated water
    region.weather.current = 'sunny';
    region.weather.highTide = false;
    region.weather.intensity = 0;
    const beforeDry = region.tiles[1][4].waterAccumulation;
    updateWaterAccumulation(region);
    expect(region.tiles[1][4].waterAccumulation).toBeLessThan(beforeDry);
  });

  it('reduces water accumulation with Drain, Embankment, Pump Station, Retention Lake, and Park', () => {
    const region = makeRegion(14, 1);
    // Top row is river so row 1 is waterfront
    for (let x = 0; x < 14; x++) {
      region.tiles[0][x].elevation = 0;
      region.tiles[0][x].surface = 'river';
    }

    // Baseline unprotected waterfront tile at (1, 1)
    // Layer 2: Embankment at (3, 1)
    placeEmbankment(region, 3, 1);

    // Layer 1: Asphalt road with Drain level 2 at (6, 4) vs asphalt road without drain at (6, 8)
    placeRoad(region, 6, 4, 'asphalt');
    placeDrain(region, 6, 4);
    placeDrain(region, 6, 4);
    placeRoad(region, 6, 8, 'asphalt');

    // Layer 3: Pump station near (10, 4), Retention lake near (10, 9), Park near (2, 10)
    placeStructure(region, 10, 4, 'pump_station');
    placeStructure(region, 10, 9, 'retention_lake');
    placeStructure(region, 2, 10, 'park_small');

    region.weather = {
      current: 'storm',
      forecast: ['rain', 'sunny', 'sunny'],
      daysRemaining: 2,
      highTide: true,
      intensity: 1,
    };

    updateWaterAccumulation(region);
    updateWaterAccumulation(region);

    // Embankment reduces waterfront surge flooding
    expect(region.tiles[1][3].waterAccumulation).toBeLessThan(
      region.tiles[1][1].waterAccumulation,
    );
    // Inline drain on road significantly reduces water vs bare asphalt
    expect(region.tiles[4][6].waterAccumulation).toBeLessThan(
      region.tiles[8][6].waterAccumulation,
    );
    // Pump station protects neighbor (9, 4) vs unprotected tile (0, 6)
    expect(region.tiles[4][9].waterAccumulation).toBeLessThan(
      region.tiles[6][0].waterAccumulation,
    );
    // Retention lake protects neighbor (9, 9)
    expect(region.tiles[9][9].waterAccumulation).toBeLessThan(
      region.tiles[6][0].waterAccumulation,
    );
    // Park protects neighbor (3, 10)
    expect(region.tiles[10][3].waterAccumulation).toBeLessThan(
      region.tiles[6][0].waterAccumulation,
    );
  });

  it('cycles weather through the forecast queue when daysRemaining reaches zero', () => {
    const region = makeRegion(8, 2);
    region.weather = {
      current: 'sunny',
      forecast: ['rain', 'storm', 'sunny'],
      daysRemaining: 1,
      highTide: false,
      intensity: 0,
    };

    const res1 = advanceWeatherDay(region, () => 0.9, true);
    expect(res1.weatherChanged).toBe(true);
    expect(res1.stormStarted).toBe(false);
    expect(region.weather!.current).toBe('rain');
    expect(region.weather!.forecast.length).toBe(3);

    region.weather!.daysRemaining = 1;
    const res2 = advanceWeatherDay(region, () => 0.9, true);
    expect(res2.weatherChanged).toBe(true);
    expect(res2.stormStarted).toBe(true);
    expect(region.weather!.current).toBe('storm');
  });
});

describe('storm damage, 50% efficiency & repair', () => {
  it('completely disables storm damage when stormsEnabled is false', () => {
    const region = makeRegion(10, 2);
    placeStructure(region, 2, 2, 'power_substation');
    placeStructure(region, 5, 2, 'water_tower');
    placeStructure(region, 2, 5, 'clinic');
    recomputeUtilitiesAndServices(region);

    // Even with rng always returning 0 (100% chance), disabled setting causes zero damage
    const damaged = applyStormDamage(region, false, () => 0);
    expect(damaged).toBe(0);
    for (const st of Object.values(region.structures)) {
      expect(st.damaged).toBeFalsy();
    }
  });

  it('applies only light damage (never deletes structures) and runs at 50% efficiency', () => {
    const region = makeRegion(10, 2);
    // Manual structure
    placeStructure(region, 2, 2, 'clinic');
    // Zone residential building (auto-grown)
    region.tiles[4][4].zone = 'residential';
    region.tiles[4][4].structureAnchor = { x: 4, y: 4 };
    region.tiles[4][4].hasPower = true;
    region.tiles[4][4].hasWater = true;
    region.structures['4,4'] = {
      id: 'auto_res_1',
      defId: 'zone_res_2',
      originX: 4,
      originY: 4,
      width: 1,
      height: 1,
      paidCost: 0,
      isManual: false,
      level: 2,
    };

    const countBefore = Object.keys(region.structures).length;
    const popBefore = getPopulationFromRegion(region);
    const econBefore = computeTileEconomics(region, region.tiles[4][4]);

    // Trigger storm damage deterministically
    const damagedCount = applyStormDamage(region, true, () => 0);
    expect(damagedCount).toBeGreaterThan(0);
    // No structures are ever lost/deleted
    expect(Object.keys(region.structures).length).toBe(countBefore);

    // Directly test 50% efficiency on damaged residential zone building
    region.structures['4,4'].damaged = true;
    const popDamaged = getPopulationFromRegion(region);
    const econDamaged = computeTileEconomics(region, region.tiles[4][4]);
    expect(popDamaged).toBe(Math.round(popBefore * 0.5));
    expect(econDamaged.taxIncome).toBe(Math.round(econBefore.taxIncome * 0.5));

    // Monthly economy still works and counts damaged building
    const monthly = computeMonthlyEconomy(region);
    expect(monthly.population).toBe(popDamaged);
  });

  it('repairs single and all damaged structures for 15-20% of build cost', () => {
    const region = makeRegion(10, 2);
    placeStructure(region, 2, 2, 'clinic'); // cost 550 -> 18% = 99
    placeStructure(region, 5, 2, 'police_station'); // cost 550 -> 18% = 99
    const clinic = region.structures['2,2'];
    const police = region.structures['5,2'];
    clinic.damaged = true;
    police.damaged = true;

    const clinicRepairCost = getStructureRepairCost(clinic);
    expect(clinicRepairCost).toBeGreaterThanOrEqual(Math.round(clinic.paidCost * 0.15));
    expect(clinicRepairCost).toBeLessThanOrEqual(Math.round(clinic.paidCost * 0.2));

    const budgetBeforeSingle = region.budget;
    const singleRes = repairStructure(region, 2, 2);
    expect(singleRes.ok).toBe(true);
    expect(clinic.damaged).toBe(false);
    expect(region.budget).toBe(budgetBeforeSingle - clinicRepairCost);

    // Re-damage clinic to test repairAllStructures
    clinic.damaged = true;
    const summary = getTotalRepairCost(region);
    expect(summary.count).toBe(2);

    const budgetBeforeAll = region.budget;
    const allRes = repairAllStructures(region);
    expect(allRes.ok).toBe(true);
    expect(allRes.repairedCount).toBe(2);
    expect(allRes.cost).toBe(summary.totalCost);
    expect(region.budget).toBe(budgetBeforeAll - summary.totalCost);
    expect(clinic.damaged).toBe(false);
    expect(police.damaged).toBe(false);
  });
});

describe('seasonal calendar & longer durations', () => {
  it('models Miền Tây dry season (Mar–Apr) vs flood season (Sep–Oct) accurately', () => {
    const dryApr = getSeasonalProfile('mien_tay', 4);
    expect(dryApr.seasonLabel).toBe('Nắng nóng');
    expect(dryApr.stormChance).toBe(0);
    expect(dryApr.rainChance).toBeLessThan(0.1);
    expect(dryApr.highTideChance).toBeLessThan(0.1);

    const floodOct = getSeasonalProfile('mien_tay', 10);
    expect(floodOct.seasonLabel).toBe('Mùa nước nổi');
    expect(floodOct.rainChance).toBeGreaterThan(0.5);
    expect(floodOct.highTideChance).toBeGreaterThan(0.5);
    expect(floodOct.stormChance).toBeGreaterThan(0);

    // Even a low roll during dry season never spawns a storm
    expect(pickNextWeather('sunny', 'mien_tay', true, () => 0.08, 4)).toBe('sunny');
  });

  it('models longer weather durations so states do not flip every few seconds', () => {
    expect(getWeatherDuration('sunny', () => 0)).toBeGreaterThanOrEqual(10);
    expect(getWeatherDuration('rain', () => 0)).toBeGreaterThanOrEqual(6);
    expect(getWeatherDuration('storm', () => 0)).toBeGreaterThanOrEqual(3);
  });
});
