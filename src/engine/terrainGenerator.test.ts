import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/gameConfig';
import type { BiomeId } from '../types/city';
import { countElevationLevels, createRegion, generateTerrain } from './terrainGenerator';

const ALL_BIOMES: BiomeId[] = ['bac_bo', 'mien_tay', 'ven_song', 'mien_trung'];

describe('terrainGenerator', () => {
  it('generates a 48x48 grid with valid Elevation levels for every Biome', () => {
    for (const biome of ALL_BIOMES) {
      const tiles = generateTerrain(biome, 4242);
      expect(tiles).toHaveLength(GAME_CONFIG.gridSize);

      for (let y = 0; y < GAME_CONFIG.gridSize; y++) {
        expect(tiles[y]).toHaveLength(GAME_CONFIG.gridSize);
        for (let x = 0; x < GAME_CONFIG.gridSize; x++) {
          const tile = tiles[y][x];
          expect(tile.x).toBe(x);
          expect(tile.y).toBe(y);
          expect([0, 1, 2, 3]).toContain(tile.elevation);
        }
      }

      const counts = countElevationLevels(tiles);
      expect(counts[0]).toBeGreaterThan(0);
      expect(counts[1]).toBeGreaterThan(0);
      expect(counts[2]).toBeGreaterThan(0);
      expect(counts[3]).toBeGreaterThan(0);
    }
  });

  it('produces deterministic terrain for the same seed and biome', () => {
    const a = generateTerrain('mien_tay', 98765);
    const b = generateTerrain('mien_tay', 98765);
    expect(a[12][20]).toEqual(b[12][20]);
    expect(countElevationLevels(a)).toEqual(countElevationLevels(b));
  });

  it('produces distinct morphology profiles across the 4 Vietnamese Biomes', () => {
    const seed = 2026;
    const bacBo = countElevationLevels(generateTerrain('bac_bo', seed));
    const mienTay = countElevationLevels(generateTerrain('mien_tay', seed));
    const venSong = countElevationLevels(generateTerrain('ven_song', seed));
    const mienTrung = generateTerrain('mien_trung', seed);

    // Mien Tay has significantly more water + low alluvial land than Bac Bo.
    expect(mienTay[0] + mienTay[1]).toBeGreaterThan(bacBo[0] + bacBo[1]);
    // Bac Bo has more high-ground/plains than Mien Tay.
    expect(bacBo[2] + bacBo[3]).toBeGreaterThan(mienTay[2] + mienTay[3]);
    // Ven Song has a clear river corridor with balanced land on both sides.
    expect(venSong[0]).toBeGreaterThan(150);
    expect(venSong[2]).toBeGreaterThan(800);
    // Mien Trung contains sandy coastline tiles and ocean on the eastern side.
    const hasSand = mienTrung.flat().some((t) => t.surface === 'sand');
    expect(hasSand).toBe(true);
    expect(mienTrung[32][62].elevation).toBe(0);
  });

  it('initializes new Regions with 12.000 VND budget and 48x48 tiles', () => {
    const region = createRegion('Làng Ven Đê', 'bac_bo', 777);
    expect(region.name).toBe('Làng Ven Đê');
    expect(region.biome).toBe('bac_bo');
    expect(region.budget).toBe(12000);
    expect(region.population).toBe(0);
    expect(region.month).toBe(1);
    expect(region.tiles).toHaveLength(64);
    expect(region.tiles[0]).toHaveLength(64);
  });
});
