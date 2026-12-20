import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY_INDEX,
  buildExportFileName,
  deleteRegionFromStorage,
  deserializeRegion,
  getRegionStorageKey,
  loadAllRegionsFromStorage,
  loadRegionFromStorage,
  loadRegionIndex,
  renameRegionInStorage,
  saveRegionToStorage,
  serializeRegion,
  type StorageLike,
} from './persistence';
import { createRegion } from './terrainGenerator';
import type { RegionState } from '../types/city';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function buildRichRegion(name = 'Sài Gòn Mới'): RegionState {
  const region = createRegion(name, 'mien_tay', 123456);
  region.budget = 45600;
  region.population = 320;
  region.tier = 3;
  region.day = 18;
  region.month = 7;
  region.year = 2028;
  region.happiness = 84;
  region.stormDamageEnabled = false;
  region.weather = {
    current: 'storm',
    forecast: ['rain', 'sunny', 'storm'],
    daysRemaining: 2,
    highTide: true,
    intensity: 0.85,
  };

  // Road with upgraded Drain
  region.tiles[10][10].road = { type: 'asphalt', drainageLevel: 3 };
  region.tiles[10][11].road = { type: 'boulevard', drainageLevel: 1 };

  // Embankment
  region.tiles[12][10].embankment = { level: 2 };

  // Multi-tile Structure (2x2) with anchors
  const structKey = '14,14';
  region.structures[structKey] = {
    id: 'st_multi_1',
    defId: 'hospital',
    originX: 14,
    originY: 14,
    width: 2,
    height: 2,
    paidCost: 1800,
    isManual: true,
    level: 2,
    damaged: true,
  };
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) {
      region.tiles[14 + dy][14 + dx].structureAnchor = { x: 14, y: 14 };
    }
  }

  return region;
}

describe('persistence', () => {
  it('serializes and deserializes a full Region preserving grid, multi-tile structures, drain, embankment, weather, and storm settings', () => {
    const original = buildRichRegion();
    const json = serializeRegion(original, false);
    const result = deserializeRegion(json);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const restored = result.region;
    expect(restored.id).toBe(original.id);
    expect(restored.name).toBe('Sài Gòn Mới');
    expect(restored.biome).toBe('mien_tay');
    expect(restored.tiles.length).toBe(64);
    expect(restored.tiles[0].length).toBe(64);
    expect(restored.budget).toBe(45600);
    expect(restored.population).toBe(320);
    expect(restored.tier).toBe(3);
    expect(restored.day).toBe(18);
    expect(restored.month).toBe(7);
    expect(restored.year).toBe(2028);
    expect(restored.happiness).toBe(84);
    expect(restored.stormDamageEnabled).toBe(false);
    expect(restored.weather).toEqual(original.weather);

    // Road + Drain
    expect(restored.tiles[10][10].road).toEqual({ type: 'asphalt', drainageLevel: 3 });
    expect(restored.tiles[10][11].road).toEqual({ type: 'boulevard', drainageLevel: 1 });

    // Embankment
    expect(restored.tiles[12][10].embankment).toEqual({ level: 2 });

    // Multi-tile Structure & anchors
    expect(restored.structures['14,14']).toEqual(original.structures['14,14']);
    expect(restored.tiles[15][15].structureAnchor).toEqual({ x: 14, y: 14 });
  });

  it('accepts direct raw RegionState JSON without envelope wrapper', () => {
    const original = buildRichRegion('Hà Nội Cổ');
    const rawJson = JSON.stringify(original);
    const result = deserializeRegion(rawJson);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.region.name).toBe('Hà Nội Cổ');
    expect(result.region.tiles.length).toBe(64);
  });

  it('safely rejects corrupted or invalid JSON data', () => {
    expect(deserializeRegion('').ok).toBe(false);
    expect(deserializeRegion('{not valid json').ok).toBe(false);
    expect(deserializeRegion('[]').ok).toBe(false);
    expect(deserializeRegion(JSON.stringify({ id: 'x' })).ok).toBe(false);

    const wrongBiome = buildRichRegion();
    const badBiomeJson = JSON.stringify({ ...wrongBiome, biome: 'mars' });
    expect(deserializeRegion(badBiomeJson).ok).toBe(false);

    const wrongGrid = buildRichRegion();
    const badGridJson = JSON.stringify({ ...wrongGrid, tiles: wrongGrid.tiles.slice(0, 10) });
    expect(deserializeRegion(badGridJson).ok).toBe(false);

    const badElevation = buildRichRegion();
    badElevation.tiles[0][0].elevation = 9 as unknown as 0;
    expect(deserializeRegion(JSON.stringify(badElevation)).ok).toBe(false);

    const badWeather = buildRichRegion();
    badWeather.weather = {
      current: 'tornado' as unknown as 'storm',
      forecast: [],
      daysRemaining: 1,
      highTide: false,
      intensity: 1,
    };
    expect(deserializeRegion(JSON.stringify(badWeather)).ok).toBe(false);

    const badStruct = buildRichRegion();
    badStruct.structures['14,14'].originX = 999;
    expect(deserializeRegion(JSON.stringify(badStruct)).ok).toBe(false);
  });

  it('persists, lists, renames, isolates, and deletes multiple independent Regions in storage', () => {
    const storage = createMemoryStorage();
    const r1 = buildRichRegion('Đà Nẵng Xanh');
    const r2 = createRegion('Cần Thơ Sông Nước', 'ven_song', 654321);
    r1.updatedAt = 1000;
    r2.updatedAt = 2000;

    expect(saveRegionToStorage(r1, storage)).toBe(true);
    expect(saveRegionToStorage(r2, storage)).toBe(true);

    // Keys follow spec: caitown_regions and caitown_region_<id>
    expect(storage.getItem(STORAGE_KEY_INDEX)).not.toBeNull();
    expect(storage.getItem(getRegionStorageKey(r1.id))).not.toBeNull();
    expect(storage.getItem(getRegionStorageKey(r2.id))).not.toBeNull();

    // Index sorted newest first
    const index = loadRegionIndex(storage);
    expect(index.map((m) => m.id)).toEqual([r2.id, r1.id]);

    // Rename one region without touching the other
    const renamed = renameRegionInStorage(r1.id, 'Đà Nẵng Biển Xanh', storage);
    expect(renamed?.name).toBe('Đà Nẵng Biển Xanh');
    expect(loadRegionFromStorage(r1.id, storage)?.name).toBe('Đà Nẵng Biển Xanh');
    expect(loadRegionFromStorage(r2.id, storage)?.name).toBe('Cần Thơ Sông Nước');

    // Load all
    const all = loadAllRegionsFromStorage(storage);
    expect(all.length).toBe(2);

    // Delete one
    expect(deleteRegionFromStorage(r2.id, storage)).toBe(true);
    expect(loadRegionFromStorage(r2.id, storage)).toBeNull();
    expect(loadRegionIndex(storage).map((m) => m.id)).toEqual([r1.id]);
    expect(loadRegionFromStorage(r1.id, storage)?.budget).toBe(45600);
  });

  it('builds a clean ASCII filename for JSON export from Vietnamese region names', () => {
    const region = buildRichRegion('Đồng Bằng Sông Cửu Long');
    const filename = buildExportFileName(region);
    expect(filename.startsWith('caitown-dong-bang-song-cuu-long-')).toBe(true);
    expect(filename.endsWith('.json')).toBe(true);
  });
});
