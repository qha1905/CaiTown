import { describe, expect, it } from 'vitest';
import type { RegionState, Tile, Vehicle } from '../types/city';
import {
  computeVehicleSpeedMultiplier,
  getDesiredVehicleCount,
  pickVehicleType,
  spawnVehicle,
  stepVehicles,
} from './traffic';

function makeFlatRegion(size = 8): RegionState {
  const tiles: Tile[][] = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      elevation: 2 as const,
      surface: 'grass' as const,
      waterAccumulation: 0,
      variant: 0.5,
    })),
  );
  return {
    id: 'test-traffic',
    name: 'Test',
    biome: 'ven_song',
    seed: 1,
    createdAt: 0,
    updatedAt: 0,
    budget: 10000,
    population: 120,
    tier: 1,
    day: 1,
    month: 1,
    year: 2026,
    happiness: 70,
    rci: { residential: 50, commercial: 30, industrial: 20 },
    lastTaxIncome: 0,
    lastUpkeepCost: 0,
    lastNetIncome: 0,
    weather: {
      current: 'sunny',
      forecast: ['rain', 'sunny', 'sunny'],
      daysRemaining: 2,
      highTide: false,
      intensity: 0,
    },
    tiles,
    structures: {},
  };
}

describe('traffic engine', () => {
  it('spawns motorbikes as the majority vehicle type', () => {
    const counts: Record<string, number> = {};
    const samples = 200;
    for (let i = 0; i < samples; i++) {
      const r = i / samples;
      const type = pickVehicleType(() => r, true, true);
      counts[type] = (counts[type] ?? 0) + 1;
    }
    expect(counts.motorbike).toBeGreaterThan(samples * 0.5);
    expect(counts.car).toBeGreaterThan(0);
    expect(counts.bus).toBeGreaterThan(0);
    expect(counts.truck).toBeGreaterThan(0);
    expect(counts.fire_truck).toBeGreaterThan(0);
    expect(counts.ambulance).toBeGreaterThan(0);
  });

  it('slows vehicles down noticeably during rain, storm, and flooding', () => {
    const region = makeFlatRegion(4);
    const tile = region.tiles[1][1];
    tile.road = { type: 'asphalt', drainageLevel: 0 };

    const dry = computeVehicleSpeedMultiplier(tile, 'sunny');
    const rain = computeVehicleSpeedMultiplier(tile, 'rain');
    const storm = computeVehicleSpeedMultiplier(tile, 'storm');

    tile.waterAccumulation = 0.5;
    const flooded = computeVehicleSpeedMultiplier(tile, 'rain');

    tile.waterAccumulation = 0.8;
    const severeFlooded = computeVehicleSpeedMultiplier(tile, 'storm');

    expect(rain).toBeLessThan(dry);
    expect(storm).toBeLessThan(rain);
    expect(flooded).toBeLessThan(rain);
    expect(severeFlooded).toBeLessThan(flooded);
  });

  it('scales desired vehicle count with population and commercial density', () => {
    const region = makeFlatRegion(8);
    for (let x = 0; x < 8; x++) {
      region.tiles[2][x].road = { type: 'asphalt', drainageLevel: 0 };
    }
    region.population = 0;
    const lowCount = getDesiredVehicleCount(region);

    region.population = 200;
    region.structures['1,1'] = {
      id: 'c1',
      defId: 'zone_com_1',
      originX: 1,
      originY: 1,
      width: 1,
      height: 1,
      paidCost: 0,
      isManual: false,
      level: 2,
    };
    const highCount = getDesiredVehicleCount(region);
    expect(highCount).toBeGreaterThan(lowCount);
  });

  it('moves vehicles along connected roads and adds trafficLoad', () => {
    const region = makeFlatRegion(6);
    region.tiles[2][1].road = { type: 'asphalt', drainageLevel: 0 };
    region.tiles[2][2].road = { type: 'asphalt', drainageLevel: 0 };
    region.tiles[2][3].road = { type: 'asphalt', drainageLevel: 0 };

    const spawned = spawnVehicle(
      region,
      [
        { x: 1, y: 2 },
        { x: 2, y: 2 },
        { x: 3, y: 2 },
      ],
      () => 0.1,
    );
    expect(spawned).not.toBeNull();

    const vehicles: Vehicle[] = [spawned!];
    const next = stepVehicles(vehicles, region, 0.25, () => 0.5);
    expect(next.length).toBeGreaterThan(0);

    const activeLoad = region.tiles[next[0].tileY][next[0].tileX].trafficLoad ?? 0;
    expect(activeLoad).toBeGreaterThan(0);
  });
});
