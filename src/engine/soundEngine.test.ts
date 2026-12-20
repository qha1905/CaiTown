import { describe, expect, it } from 'vitest';
import { soundEngine } from './soundEngine';

describe('procedural soundEngine', () => {
  it('safely toggles enabled state and no-ops in environments without AudioContext', () => {
    soundEngine.setEnabled(false);
    expect(soundEngine.isEnabled()).toBe(false);

    expect(() => soundEngine.playPlace()).not.toThrow();
    expect(() => soundEngine.playBulldoze()).not.toThrow();
    expect(() => soundEngine.playError()).not.toThrow();
    expect(() => soundEngine.playLevelUp()).not.toThrow();
    expect(() => soundEngine.playThunder()).not.toThrow();
    expect(() => soundEngine.updateAmbientRain('storm', 1)).not.toThrow();

    soundEngine.setEnabled(true);
    expect(soundEngine.isEnabled()).toBe(true);
    expect(() => soundEngine.playPlace()).not.toThrow();
    expect(() => soundEngine.updateAmbientRain('sunny', 0)).not.toThrow();
    expect(() => soundEngine.stopRainLoop()).not.toThrow();
  });
});
