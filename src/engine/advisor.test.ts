import { describe, expect, it } from 'vitest';
import type { RegionState, Tile } from '../types/city';
import {
  generateAdvisorAlerts,
  getDrainageRiskScore,
  getStructureIssues,
  getTileHappiness,
} from './advisor';

function makeRegion(size = 8): RegionState {
  const tiles: Tile[][] = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      elevation: 2 as const,
      surface: 'grass' as const,
      waterAccumulation: 0,
      variant: 0.5,
      hasPower: true,
      hasWater: true,
      pollution: 0,
      trafficLoad: 0,
      services: [],
    })),
  );
  return {
    id: 'test-advisor',
    name: 'Test Advisor',
    biome: 'mien_trung',
    seed: 1,
    createdAt: 0,
    updatedAt: 0,
    budget: 10000,
    population: 100,
    tier: 1,
    day: 1,
    month: 1,
    year: 2026,
    happiness: 65,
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

describe('advisor engine', () => {
  it('detects missing power, water, road, severe flood, traffic jam, and storm damage', () => {
    const region = makeRegion(6);
    region.tiles[2][2].hasPower = false;
    region.tiles[2][2].hasWater = false;
    region.tiles[2][2].waterAccumulation = 0.8;
    // Adjacent road with heavy traffic jam
    region.tiles[2][3].road = { type: 'dirt', drainageLevel: 0 };
    region.tiles[2][3].trafficLoad = 80;

    const st = {
      id: 'st1',
      defId: 'zone_res_1',
      originX: 2,
      originY: 2,
      width: 1,
      height: 1,
      paidCost: 0,
      isManual: false,
      level: 1,
      damaged: true,
    };
    region.structures['2,2'] = st;

    const issues = getStructureIssues(region, st);
    expect(issues).toContain('storm_damage');
    expect(issues).toContain('no_power');
    expect(issues).toContain('no_water');
    expect(issues).toContain('severe_flood');
    expect(issues).toContain('traffic_jam');
    expect(issues).not.toContain('no_road');

    // Remove adjacent road -> should flag no_road
    region.tiles[2][3].road = undefined;
    expect(getStructureIssues(region, st)).toContain('no_road');
  });

  it('computes contextual Vietnamese advisor alerts for tropical depression and local flood', () => {
    const region = makeRegion(6);
    region.weather = {
      current: 'rain',
      forecast: ['storm', 'rain', 'sunny'],
      daysRemaining: 1,
      highTide: true,
      intensity: 0.65,
    };
    region.tiles[3][4].waterAccumulation = 0.5; // local flood

    const alerts = generateAdvisorAlerts(region);
    const stormAlert = alerts.find((a) => a.category === 'weather_storm');
    const floodAlert = alerts.find((a) => a.category === 'local_flood');

    expect(stormAlert).toBeDefined();
    expect(stormAlert!.title).toContain('áp thấp nhiệt đới');
    expect(floodAlert).toBeDefined();
    expect(floodAlert!.targetCoord).toEqual({ x: 4, y: 3 });
  });

  it('scores drainage risk and tile happiness accurately', () => {
    const region = makeRegion(4);
    const lowTile = region.tiles[1][1];
    lowTile.elevation = 1;
    lowTile.waterAccumulation = 0.6;
    const highRisk = getDrainageRiskScore(lowTile);

    const protectedTile = region.tiles[1][2];
    protectedTile.elevation = 3;
    protectedTile.road = { type: 'asphalt', drainageLevel: 3 };
    protectedTile.services = ['flood', 'park'];
    const lowRisk = getDrainageRiskScore(protectedTile);

    expect(highRisk).toBeGreaterThan(lowRisk);

    const happyTile = region.tiles[2][1];
    happyTile.services = ['park', 'health', 'education'];
    const sadTile = region.tiles[2][2];
    sadTile.zone = 'residential';
    sadTile.hasPower = false;
    sadTile.hasWater = false;
    sadTile.pollution = 60;

    expect(getTileHappiness(region, happyTile)).toBeGreaterThan(
      getTileHappiness(region, sadTile),
    );
  });
});
