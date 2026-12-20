import { describe, expect, it } from 'vitest';
import { DRAIN_UPGRADE, getStructureDefinition } from '../data/catalog';
import {
  anchorKey,
  bulldozeTile,
  canMoveStructure,
  canPlaceBridge,
  deleteQuickEditTarget,
  getDragSelectionTiles,
  getMoveStructurePreview,
  getQuickEditTarget,
  moveStructure,
  placeBridge,
  placeDrain,
  placeEmbankment,
  placeRoad,
  placeStructure,
  placeZone,
} from './cityActions';
import type { CityTier, RegionState, Tile } from '../types/city';

function makeRegion(budget = 20000, tier: CityTier = 5): RegionState {
  const size = 10;
  const tiles: Tile[][] = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      elevation: x === 0 ? 0 : x === 1 ? 1 : 2,
      surface: x === 0 ? 'river' : x === 1 ? 'alluvial' : 'grass',
      waterAccumulation: 0,
      variant: 0.5,
    })),
  );
  return {
    id: 'test-region',
    name: 'Test City',
    biome: 'bac_bo',
    seed: 1,
    createdAt: 0,
    updatedAt: 0,
    budget,
    population: 0,
    tier,
    day: 1,
    month: 1,
    year: 2026,
    happiness: 75,
    rci: { residential: 50, commercial: 30, industrial: 30 },
    lastTaxIncome: 0,
    lastUpkeepCost: 0,
    lastNetIncome: 0,
    tiles,
    structures: {},
  };
}

describe('cityActions', () => {
  it('places roads on land and bridges on water, upgrades road type preserving Drain', () => {
    const region = makeRegion();

    // Place dirt road on land
    const r1 = placeRoad(region, 2, 2, 'dirt');
    expect(r1.ok).toBe(true);
    expect(region.tiles[2][2].road).toEqual({ type: 'dirt', drainageLevel: 0 });

    // Upgrade inline Drain up to max level 3
    expect(placeDrain(region, 2, 2).ok).toBe(true);
    expect(placeDrain(region, 2, 2).ok).toBe(true);
    expect(placeDrain(region, 2, 2).ok).toBe(true);
    expect(region.tiles[2][2].road?.drainageLevel).toBe(DRAIN_UPGRADE.maxLevel);
    expect(placeDrain(region, 2, 2).ok).toBe(false);

    // Cannot place Drain on tile without road
    expect(placeDrain(region, 3, 3).ok).toBe(false);

    // Upgrade road type preserves existing drainageLevel
    const r2 = placeRoad(region, 2, 2, 'asphalt');
    expect(r2.ok).toBe(true);
    expect(region.tiles[2][2].road?.type).toBe('asphalt');
    expect(region.tiles[2][2].road?.drainageLevel).toBe(3);

    // Place bridge road on water (elevation = 0)
    const bridge = placeRoad(region, 0, 2, 'concrete');
    expect(bridge.ok).toBe(true);
    expect(region.tiles[2][0].road?.type).toBe('concrete');
  });

  it('places Embankment only on waterfront land tiles', () => {
    const region = makeRegion();
    // Water tile rejected
    expect(placeEmbankment(region, 0, 4).ok).toBe(false);
    // Inland tile rejected
    expect(placeEmbankment(region, 5, 4).ok).toBe(false);
    // Waterfront tile accepted (x=1 borders water at x=0)
    expect(placeEmbankment(region, 1, 4).ok).toBe(true);
    expect(region.tiles[4][1].embankment).toEqual({ level: 1 });
  });

  it('places multi-tile structures (2x2 and 3x3) using Anchor Tile and prevents collisions', () => {
    const region = makeRegion();
    const marketDef = getStructureDefinition('ben_thanh_market'); // 3x3
    const startBudget = region.budget;

    const placed = placeStructure(region, 3, 3, 'ben_thanh_market');
    expect(placed.ok).toBe(true);
    expect(region.budget).toBe(startBudget - marketDef.cost);
    expect(region.structures[anchorKey(3, 3)]).toBeDefined();

    // Every tile in 3x3 footprint points to Anchor Tile (3, 3)
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        expect(region.tiles[3 + dy][3 + dx].structureAnchor).toEqual({ x: 3, y: 3 });
      }
    }

    // Collision with overlapping 2x2 structure blocked
    expect(placeStructure(region, 5, 5, 'school').ok).toBe(false);
    // Building across water rejected for land-only structure
    expect(placeStructure(region, 0, 2, 'school').ok).toBe(false);
    // Out-of-bounds footprint rejected
    expect(placeStructure(region, 9, 9, 'school').ok).toBe(false);
  });

  it('bulldozing any tile of a multi-tile Structure clears the full footprint and refunds 50% once', () => {
    const region = makeRegion();
    const def = getStructureDefinition('school'); // 2x2
    placeStructure(region, 4, 4, 'school');
    const afterPlace = region.budget;

    // Bulldoze non-anchor corner (5, 5)
    const b1 = bulldozeTile(region, 5, 5);
    expect(b1.ok).toBe(true);
    expect(b1.refund).toBe(Math.floor(def.cost * 0.5));
    expect(region.budget).toBe(afterPlace + Math.floor(def.cost * 0.5));
    expect(region.structures[anchorKey(4, 4)]).toBeUndefined();

    // All 4 tiles cleared
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        expect(region.tiles[4 + dy][4 + dx].structureAnchor).toBeUndefined();
      }
    }

    // Bulldozing anchor again does not double-refund
    const b2 = bulldozeTile(region, 4, 4);
    expect(b2.ok).toBe(false);
  });

  it('places and bulldozes Zone tiles with 50% refund', () => {
    const region = makeRegion();
    const start = region.budget;
    expect(placeZone(region, 6, 6, 'residential').ok).toBe(true);
    expect(region.tiles[6][6].zone).toBe('residential');
    const spent = start - region.budget;

    const b = bulldozeTile(region, 6, 6);
    expect(b.ok).toBe(true);
    expect(b.refund).toBe(Math.floor(spent * 0.5));
    expect(region.tiles[6][6].zone).toBeUndefined();
  });

  it('moves manual multi-tile Structure for 10% fee, supports self-overlap, and updates Anchor Tile', () => {
    const region = makeRegion(20000);
    const def = getStructureDefinition('school'); // 2x2
    placeStructure(region, 3, 3, 'school');
    const afterPlace = region.budget;
    const expectedMoveCost = Math.floor(def.cost * 0.1);

    // Inspect from a non-anchor corner (4, 4)
    const target = getQuickEditTarget(region, 4, 4);
    expect(target).not.toBeNull();
    expect(target?.kind).toBe('structure');
    expect(target?.x).toBe(3);
    expect(target?.y).toBe(3);
    expect(target?.canMove).toBe(true);
    expect(target?.canDelete).toBe(true);
    expect(target?.moveCost).toBe(expectedMoveCost);
    expect(target?.deleteRefund).toBe(Math.floor(def.cost * 0.5));

    // Shift right by 1 tile (overlaps own footprint columns x=4)
    const preview = getMoveStructurePreview(region, { x: 3, y: 3 }, { x: 4, y: 3 });
    expect(preview?.valid).toBe(true);
    expect(preview?.cost).toBe(expectedMoveCost);
    expect(preview?.tiles).toHaveLength(4);

    const moved = moveStructure(region, 4, 4, 4, 3);
    expect(moved.ok).toBe(true);
    expect(moved.cost).toBe(expectedMoveCost);
    expect(region.budget).toBe(afterPlace - expectedMoveCost);
    expect(region.structures[anchorKey(3, 3)]).toBeUndefined();
    expect(region.structures[anchorKey(4, 3)]).toBeDefined();
    expect(region.tiles[3][3].structureAnchor).toBeUndefined();
    expect(region.tiles[4][3].structureAnchor).toBeUndefined();
    expect(region.tiles[3][4].structureAnchor).toEqual({ x: 4, y: 3 });
    expect(region.tiles[4][5].structureAnchor).toEqual({ x: 4, y: 3 });

    // Moving to same origin is a no-op
    expect(moveStructure(region, 4, 3, 4, 3).ok).toBe(false);
    // Moving onto water (x=0) is blocked
    expect(moveStructure(region, 4, 3, 0, 3).ok).toBe(false);
    // Moving with insufficient budget is blocked
    region.budget = expectedMoveCost - 1;
    expect(canMoveStructure(region, 4, 3, 6, 6).ok).toBe(false);
  });

  it('forbids moving Road, Embankment, Zone, and zone-grown buildings; allows delete/demolish with 50% refund', () => {
    const region = makeRegion(20000);
    // Empty tile has no quick edit target
    expect(getQuickEditTarget(region, 8, 8)).toBeNull();

    // Road with inline Drain
    placeRoad(region, 2, 2, 'concrete');
    placeDrain(region, 2, 2);
    const roadTarget = getQuickEditTarget(region, 2, 2);
    expect(roadTarget?.kind).toBe('road');
    expect(roadTarget?.canMove).toBe(false);
    expect(roadTarget?.canDelete).toBe(true);
    expect(roadTarget?.hasDrain).toBe(true);
    expect(moveStructure(region, 2, 2, 3, 2).ok).toBe(false);

    // Embankment
    placeEmbankment(region, 1, 5);
    const embTarget = getQuickEditTarget(region, 1, 5);
    expect(embTarget?.kind).toBe('embankment');
    expect(embTarget?.canMove).toBe(false);
    expect(embTarget?.canDelete).toBe(true);
    expect(moveStructure(region, 1, 5, 1, 6).ok).toBe(false);

    // Zone-grown building (isManual = false) sitting on a residential zone tile
    placeZone(region, 5, 5, 'residential');
    region.structures[anchorKey(5, 5)] = {
      id: 'zone_house_1',
      defId: 'zone_residential_lv1',
      originX: 5,
      originY: 5,
      width: 1,
      height: 1,
      paidCost: 300,
      isManual: false,
      level: 1,
    };
    region.tiles[5][5].structureAnchor = { x: 5, y: 5 };

    const zoneBuildingTarget = getQuickEditTarget(region, 5, 5);
    expect(zoneBuildingTarget?.kind).toBe('zone_building');
    expect(zoneBuildingTarget?.canMove).toBe(false);
    expect(zoneBuildingTarget?.canDelete).toBe(true);
    expect(zoneBuildingTarget?.deleteLabel).toBe('Phá dỡ');
    expect(zoneBuildingTarget?.deleteRefund).toBe(150);
    expect(moveStructure(region, 5, 5, 6, 5).ok).toBe(false);

    // Demolishing zone building refunds 50% and restores the underlying empty zone tile
    const budgetBefore = region.budget;
    const demo = deleteQuickEditTarget(region, 5, 5);
    expect(demo.ok).toBe(true);
    expect(demo.refund).toBe(150);
    expect(region.budget).toBe(budgetBefore + 150);
    expect(region.tiles[5][5].structureAnchor).toBeUndefined();
    expect(region.tiles[5][5].zone).toBe('residential');
  });

  it('prevents placing locked roads and structures when city tier is too low', () => {
    const region = makeRegion(500_000, 1);

    const lockedRoad = placeRoad(region, 2, 2, 'boulevard');
    expect(lockedRoad.ok).toBe(false);
    expect(lockedRoad.reason).toContain('Cấp 2');

    const lockedStructure = placeStructure(region, 3, 3, 'ben_thanh_market');
    expect(lockedStructure.ok).toBe(false);
    expect(lockedStructure.reason).toContain('Cấp 3');

    // Unlocked items still place normally
    expect(placeRoad(region, 2, 2, 'asphalt').ok).toBe(true);
    expect(placeStructure(region, 3, 3, 'power_substation').ok).toBe(true);
  });

  it('builds bridges with the dedicated bridge tool only on water tiles (elevation 0)', () => {
    const region = makeRegion();
    // Rejected on land
    expect(canPlaceBridge(region, 2, 2, 'concrete').ok).toBe(false);
    expect(placeBridge(region, 2, 2, 'concrete').ok).toBe(false);

    // Accepted on water (x = 0 has elevation 0)
    const before = region.budget;
    const res = placeBridge(region, 0, 3, 'concrete');
    expect(res.ok).toBe(true);
    expect(region.tiles[3][0].road?.type).toBe('concrete');
    expect(before - region.budget).toBe(res.cost);
  });

  it('computes straight cardinal lines for road/bridge and 4-sided rectangles for zone/bulldoze', () => {
    // Horizontal road line even with slight vertical drift
    const hLine = getDragSelectionTiles({ kind: 'road', roadType: 'dirt' }, { x: 2, y: 5 }, { x: 6, y: 6 });
    expect(hLine).toEqual([
      { x: 2, y: 5 },
      { x: 3, y: 5 },
      { x: 4, y: 5 },
      { x: 5, y: 5 },
      { x: 6, y: 5 },
    ]);

    // Vertical bridge line when |dy| > |dx|
    const vLine = getDragSelectionTiles({ kind: 'bridge', roadType: 'concrete' }, { x: 3, y: 4 }, { x: 4, y: 1 });
    expect(vLine).toEqual([
      { x: 3, y: 4 },
      { x: 3, y: 3 },
      { x: 3, y: 2 },
      { x: 3, y: 1 },
    ]);

    // Filled 4-sided rectangle for diagonal zone drag
    const rect = getDragSelectionTiles({ kind: 'zone', zoneType: 'residential' }, { x: 5, y: 5 }, { x: 3, y: 4 });
    expect(rect).toHaveLength(6); // 3 wide x 2 tall
    expect(rect).toContainEqual({ x: 3, y: 4 });
    expect(rect).toContainEqual({ x: 5, y: 5 });
  });
});
