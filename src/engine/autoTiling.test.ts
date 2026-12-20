import { describe, expect, it } from 'vitest';
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  getEmbankmentBitmask,
  getRoadBitmask,
  getRoadShape,
  isBridgeTile,
  isWaterfrontTile,
} from './autoTiling';
import type { Tile } from '../types/city';

function makeGrid(size: number): Tile[][] {
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      elevation: 2,
      surface: 'grass',
      waterAccumulation: 0,
      variant: 0.5,
    })),
  );
}

describe('autoTiling', () => {
  it('computes 4-bit Road bitmask and classifies isolated, dead-end, straight, corner, tee, and cross', () => {
    const tiles = makeGrid(5);
    tiles[2][2].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(0);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('isolated');

    // Dead end (N)
    tiles[1][2].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_N);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('dead_end');

    // Straight NS
    tiles[3][2].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_N | DIR_S);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('straight_ns');

    // Corner NE
    delete tiles[3][2].road;
    tiles[2][3].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_N | DIR_E);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('corner');

    // Straight EW
    delete tiles[1][2].road;
    tiles[2][1].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_E | DIR_W);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('straight_ew');

    // Tee (N, E, W)
    tiles[1][2].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_N | DIR_E | DIR_W);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('tee');

    // Cross (N, E, S, W)
    tiles[3][2].road = { type: 'asphalt', drainageLevel: 0 };
    expect(getRoadBitmask(tiles, 2, 2)).toBe(DIR_N | DIR_E | DIR_S | DIR_W);
    expect(getRoadShape(getRoadBitmask(tiles, 2, 2))).toBe('cross');
  });

  it('detects bridge tiles when Road spans water (Elevation = 0)', () => {
    const tiles = makeGrid(3);
    tiles[1][1].elevation = 0;
    tiles[1][1].surface = 'river';
    expect(isBridgeTile(tiles[1][1])).toBe(false);

    tiles[1][1].road = { type: 'concrete', drainageLevel: 0 };
    expect(isBridgeTile(tiles[1][1])).toBe(true);

    tiles[0][1].road = { type: 'concrete', drainageLevel: 0 };
    expect(isBridgeTile(tiles[0][1])).toBe(false);
  });

  it('detects waterfront tiles and computes Embankment bitmask', () => {
    const tiles = makeGrid(5);
    tiles[2][2].elevation = 0;
    tiles[2][2].surface = 'river';

    expect(isWaterfrontTile(tiles, 2, 2)).toBe(false); // water itself
    expect(isWaterfrontTile(tiles, 2, 1)).toBe(true); // N of water
    expect(isWaterfrontTile(tiles, 3, 2)).toBe(true); // E of water
    expect(isWaterfrontTile(tiles, 0, 0)).toBe(false); // inland

    tiles[2][1].embankment = { level: 1 };
    tiles[2][3].embankment = { level: 1 };
    expect(getEmbankmentBitmask(tiles, 2, 2)).toBe(DIR_W | DIR_E);
    expect(getEmbankmentBitmask(tiles, 2, 1)).toBe(0);
  });
});
