import { describe, expect, it } from 'vitest';
import {
  computeLightingState,
  cycleDayNightMode,
  getPhaseFromTimeOfDay,
  getTargetTimeForMode,
  stepTimeOfDayToward,
} from './dayNight';

describe('dayNight engine', () => {
  it('classifies day/night phases across [0, 1)', () => {
    expect(getPhaseFromTimeOfDay(0.05)).toBe('night');
    expect(getPhaseFromTimeOfDay(0.25)).toBe('dawn');
    expect(getPhaseFromTimeOfDay(0.5)).toBe('day');
    expect(getPhaseFromTimeOfDay(0.76)).toBe('dusk');
    expect(getPhaseFromTimeOfDay(0.92)).toBe('night');
  });

  it('cycles modes in auto -> day -> night -> auto order', () => {
    expect(cycleDayNightMode('auto')).toBe('day');
    expect(cycleDayNightMode('day')).toBe('night');
    expect(cycleDayNightMode('night')).toBe('auto');
  });

  it('computes bright daylight at noon and deep night at midnight', () => {
    const noon = computeLightingState(0.5);
    const midnight = computeLightingState(0.98);
    const dusk = computeLightingState(0.76);

    expect(noon.phase).toBe('day');
    expect(noon.nightFactor).toBeCloseTo(0, 2);
    expect(noon.overlayAlpha).toBeLessThan(0.05);

    expect(midnight.phase).toBe('night');
    expect(midnight.nightFactor).toBeGreaterThan(0.9);
    expect(midnight.overlayAlpha).toBeGreaterThan(0.4);

    expect(dusk.phase).toBe('dusk');
    expect(dusk.warmFactor).toBeGreaterThan(0.8);
    expect(dusk.nightFactor).toBeGreaterThan(0.2);
  });

  it('steps smoothly along the shortest circular arc', () => {
    // Crossing midnight: 0.96 -> 0.04 should move forward (+0.05), wrapping to 0.01.
    const stepped = stepTimeOfDayToward(0.96, 0.04, 0.1, 0.5);
    expect(stepped).toBeCloseTo(0.01, 4);

    // Day target clamps cleanly
    expect(getTargetTimeForMode('day', 0.1)).toBe(0.5);
    expect(getTargetTimeForMode('night', 0.5)).toBe(0.96);
    expect(getTargetTimeForMode('auto', 1.25)).toBeCloseTo(0.25, 4);
  });
});
