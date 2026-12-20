import type { DayNightMode, DayNightPhase } from '../types/city';

export const DAY_NIGHT_CYCLE_SECONDS = 180;

export interface LightingState {
  phase: DayNightPhase;
  /** Normalized cycle position in [0, 1). 0.5 = noon, 0.0 / 0.95 = midnight. */
  timeOfDay: number;
  /** Ambient lighting tint overlaid over the world (before emissive lights). */
  overlayR: number;
  overlayG: number;
  overlayB: number;
  overlayAlpha: number;
  /** 0 = bright day, 1 = full night (controls streetlights & lit windows). */
  nightFactor: number;
  /** 0..1 warm glow factor peaking at dawn and dusk. */
  warmFactor: number;
  /** Backdrop gradient colors. */
  skyTop: string;
  skyMid: string;
  skyBottom: string;
}

interface ColorStop {
  t: number;
  r: number;
  g: number;
  b: number;
  a: number;
  nightFactor: number;
  warmFactor: number;
  skyTop: [number, number, number];
  skyMid: [number, number, number];
  skyBottom: [number, number, number];
}

// Keyframes around [0, 1]: 0.00 midnight -> 0.25 dawn -> 0.50 noon -> 0.75 dusk -> 1.00 midnight
const KEYFRAMES: ColorStop[] = [
  {
    t: 0.0,
    r: 10,
    g: 22,
    b: 54,
    a: 0.5,
    nightFactor: 1.0,
    warmFactor: 0.0,
    skyTop: [7, 16, 36],
    skyMid: [11, 26, 54],
    skyBottom: [6, 15, 32],
  },
  {
    t: 0.17,
    r: 12,
    g: 26,
    b: 58,
    a: 0.46,
    nightFactor: 0.92,
    warmFactor: 0.08,
    skyTop: [10, 22, 48],
    skyMid: [16, 34, 66],
    skyBottom: [9, 20, 42],
  },
  {
    t: 0.25,
    r: 255,
    g: 158,
    b: 98,
    a: 0.2,
    nightFactor: 0.28,
    warmFactor: 0.92,
    skyTop: [36, 62, 102],
    skyMid: [122, 92, 98],
    skyBottom: [28, 52, 78],
  },
  {
    t: 0.34,
    r: 255,
    g: 238,
    b: 205,
    a: 0.03,
    nightFactor: 0.0,
    warmFactor: 0.15,
    skyTop: [15, 60, 92],
    skyMid: [21, 80, 117],
    skyBottom: [12, 48, 72],
  },
  {
    t: 0.66,
    r: 255,
    g: 242,
    b: 215,
    a: 0.0,
    nightFactor: 0.0,
    warmFactor: 0.08,
    skyTop: [15, 60, 92],
    skyMid: [21, 80, 117],
    skyBottom: [12, 48, 72],
  },
  {
    t: 0.76,
    r: 245,
    g: 120,
    b: 64,
    a: 0.24,
    nightFactor: 0.38,
    warmFactor: 1.0,
    skyTop: [34, 46, 88],
    skyMid: [128, 74, 82],
    skyBottom: [24, 38, 68],
  },
  {
    t: 0.85,
    r: 14,
    g: 28,
    b: 62,
    a: 0.45,
    nightFactor: 0.9,
    warmFactor: 0.1,
    skyTop: [9, 20, 44],
    skyMid: [14, 30, 62],
    skyBottom: [8, 18, 38],
  },
  {
    t: 1.0,
    r: 10,
    g: 22,
    b: 54,
    a: 0.5,
    nightFactor: 1.0,
    warmFactor: 0.0,
    skyTop: [7, 16, 36],
    skyMid: [11, 26, 54],
    skyBottom: [6, 15, 32],
  },
];

function wrap01(t: number): number {
  const m = t % 1;
  return m < 0 ? m + 1 : m;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgb(${r}, ${g}, ${bl})`;
}

export function getPhaseFromTimeOfDay(timeOfDay: number): DayNightPhase {
  const t = wrap01(timeOfDay);
  if (t >= 0.2 && t < 0.31) return 'dawn';
  if (t >= 0.31 && t < 0.7) return 'day';
  if (t >= 0.7 && t < 0.82) return 'dusk';
  return 'night';
}

export function getTargetTimeForMode(mode: DayNightMode, autoTime: number): number {
  if (mode === 'day') return 0.5;
  if (mode === 'night') return 0.96;
  return wrap01(autoTime);
}

/**
 * Smoothly moves currentTimeOfDay toward targetTimeOfDay along the shortest arc
 * on the circular [0, 1) clock so switching modes never snaps abruptly.
 */
export function stepTimeOfDayToward(
  current: number,
  target: number,
  dtSec: number,
  speed = 0.65,
): number {
  const cur = wrap01(current);
  const tgt = wrap01(target);
  let diff = tgt - cur;
  if (diff > 0.5) diff -= 1;
  if (diff < -0.5) diff += 1;

  const maxStep = Math.max(0, dtSec) * speed;
  if (Math.abs(diff) <= maxStep) return tgt;
  return wrap01(cur + Math.sign(diff) * maxStep);
}

/** Evaluates interpolated ambient lighting, night glow factor, and sky gradient. */
export function computeLightingState(timeOfDay: number): LightingState {
  const t = wrap01(timeOfDay);
  let left = KEYFRAMES[0];
  let right = KEYFRAMES[KEYFRAMES.length - 1];

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (t >= KEYFRAMES[i].t && t <= KEYFRAMES[i + 1].t) {
      left = KEYFRAMES[i];
      right = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = right.t - left.t;
  const rawU = span > 0 ? (t - left.t) / span : 0;
  // Smoothstep easing for natural dusk/dawn transitions
  const u = rawU * rawU * (3 - 2 * rawU);

  return {
    phase: getPhaseFromTimeOfDay(t),
    timeOfDay: t,
    overlayR: Math.round(lerp(left.r, right.r, u)),
    overlayG: Math.round(lerp(left.g, right.g, u)),
    overlayB: Math.round(lerp(left.b, right.b, u)),
    overlayAlpha: lerp(left.a, right.a, u),
    nightFactor: lerp(left.nightFactor, right.nightFactor, u),
    warmFactor: lerp(left.warmFactor, right.warmFactor, u),
    skyTop: lerpRgb(left.skyTop, right.skyTop, u),
    skyMid: lerpRgb(left.skyMid, right.skyMid, u),
    skyBottom: lerpRgb(left.skyBottom, right.skyBottom, u),
  };
}

export function getDayNightModeLabel(mode: DayNightMode): string {
  switch (mode) {
    case 'auto':
      return 'Tự động';
    case 'day':
      return 'Luôn ngày';
    case 'night':
      return 'Luôn đêm';
  }
}

export function getDayNightModeIcon(mode: DayNightMode): string {
  switch (mode) {
    case 'auto':
      return '🌓';
    case 'day':
      return '☀️';
    case 'night':
      return '🌙';
  }
}

export function getDayNightPhaseLabel(phase: DayNightPhase): string {
  switch (phase) {
    case 'dawn':
      return 'Bình minh';
    case 'day':
      return 'Ban ngày';
    case 'dusk':
      return 'Hoàng hôn';
    case 'night':
      return 'Ban đêm';
  }
}

export function cycleDayNightMode(mode: DayNightMode): DayNightMode {
  if (mode === 'auto') return 'day';
  if (mode === 'day') return 'night';
  return 'auto';
}
