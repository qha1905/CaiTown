import { describe, expect, it } from 'vitest';
import {
  centerCameraOnGrid,
  getVisibleTileRange,
  gridToScreen,
  pickTileAtScreen,
  screenToGrid,
  screenToTile,
  zoomAtPoint,
} from './isoProjection';
import { generateTerrain } from './terrainGenerator';
import type { CameraState, Elevation } from '../types/city';

describe('IsoProjection', () => {
  const cameras: CameraState[] = [
    { offsetX: 0, offsetY: 0, zoom: 1 },
    { offsetX: 420, offsetY: -180, zoom: 0.75 },
    { offsetX: -125, offsetY: 310, zoom: 1.85 },
  ];
  const elevations: Elevation[] = [0, 1, 2, 3];

  it('round-trips gridToScreen -> screenToGrid accurately across elevations, pan, and zoom', () => {
    for (const camera of cameras) {
      for (const elev of elevations) {
        for (const [gx, gy] of [
          [0, 0],
          [12, 5],
          [24, 24],
          [47, 47],
          [18.25, 33.75],
        ]) {
          const screen = gridToScreen(gx, gy, elev, camera);
          const back = screenToGrid(screen.x, screen.y, elev, camera);
          expect(back.x).toBeCloseTo(gx, 6);
          expect(back.y).toBeCloseTo(gy, 6);
        }
      }
    }
  });

  it('round-trips screenToTile to the exact integer tile at its center', () => {
    const camera: CameraState = { offsetX: 640, offsetY: 120, zoom: 1.2 };
    for (const elev of elevations) {
      const center = gridToScreen(15, 22, elev, camera);
      const picked = screenToTile(center.x, center.y, elev, camera);
      expect(picked).toEqual({ x: 15, y: 22 });
    }
  });

  it('applies elevation as a vertical upward offset scaled by zoom', () => {
    const camera: CameraState = { offsetX: 300, offsetY: 200, zoom: 1.5 };
    const p0 = gridToScreen(10, 10, 0, camera);
    const p1 = gridToScreen(10, 10, 1, camera);
    const p3 = gridToScreen(10, 10, 3, camera);
    expect(p0.x).toBeCloseTo(p1.x, 6);
    expect(p1.y).toBeLessThan(p0.y);
    expect(p0.y - p3.y).toBeCloseTo((p0.y - p1.y) * 3, 6);
  });

  it('keeps the world point stationary when zooming around a cursor position', () => {
    const camera: CameraState = { offsetX: 500, offsetY: 100, zoom: 1 };
    const cursorX = 740;
    const cursorY = 390;

    const before = screenToGrid(cursorX, cursorY, 2, camera);
    const zoomed = zoomAtPoint(camera, cursorX, cursorY, 1.75);
    const after = screenToGrid(cursorX, cursorY, 2, zoomed);

    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('clamps zoom within configured limits', () => {
    const camera: CameraState = { offsetX: 0, offsetY: 0, zoom: 1 };
    expect(zoomAtPoint(camera, 0, 0, 99).zoom).toBeLessThanOrEqual(2.5);
    expect(zoomAtPoint(camera, 0, 0, 0.01).zoom).toBeGreaterThanOrEqual(0.35);
  });

  it('centers the camera cleanly on a target grid coordinate', () => {
    const camera = centerCameraOnGrid(24, 24, 1280, 720, 0.9, 2);
    const center = gridToScreen(24, 24, 2, camera);
    expect(center.x).toBeCloseTo(640, 6);
    expect(center.y).toBeCloseTo(360, 6);
  });

  it('picks the exact tile at its projected center across a real terrain grid', () => {
    const tiles = generateTerrain('ven_song', 12345);
    const camera = centerCameraOnGrid(24, 24, 1280, 720, 1, 1);

    for (const [tx, ty] of [
      [10, 10],
      [24, 24],
      [35, 12],
    ]) {
      const tile = tiles[ty][tx];
      const screen = gridToScreen(tx, ty, tile.elevation, camera);
      const picked = pickTileAtScreen(screen.x, screen.y, tiles, camera);
      expect(picked).not.toBeNull();
      expect(picked?.x).toBe(tx);
      expect(picked?.y).toBe(ty);
    }
  });

  it('returns clamped visible tile bounds for viewport culling', () => {
    const camera = centerCameraOnGrid(24, 24, 800, 600, 1.5, 2);
    const range = getVisibleTileRange(48, camera, 800, 600);
    expect(range.minX).toBeGreaterThanOrEqual(0);
    expect(range.minY).toBeGreaterThanOrEqual(0);
    expect(range.maxX).toBeLessThanOrEqual(47);
    expect(range.maxY).toBeLessThanOrEqual(47);
    expect(range.minX).toBeLessThan(range.maxX);
    expect(range.minY).toBeLessThan(range.maxY);
  });
});
