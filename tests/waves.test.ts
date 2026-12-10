import { describe, expect, it } from 'vitest';
import {
  addTimeWithCap,
  calculatePoints,
  comboMultiplier,
  consumeTimeBonus,
  createFormation,
  waveModifierForRound,
} from '../src/game/game';
import { GRID_COLS, HEAD_SAFE_ROW } from '../src/game/types';

describe('waveModifierForRound', () => {
  it('starts with two standard waves', () => {
    expect(waveModifierForRound(1)).toBe('standard');
    expect(waveModifierForRound(2)).toBe('standard');
  });

  it('cycles through the modifiers from wave 3', () => {
    expect(waveModifierForRound(3)).toBe('drift');
    expect(waveModifierForRound(4)).toBe('restless');
    expect(waveModifierForRound(5)).toBe('scattered');
    expect(waveModifierForRound(6)).toBe('bonus');
    expect(waveModifierForRound(7)).toBe('drift');
  });
});

describe('wave formations', () => {
  it('keeps scattered aliens inside the grid and below the head-safe line', () => {
    let id = 1;
    const aliens = createFormation(() => id++, () => 0.5, 'scattered');

    for (const alien of aliens) {
      expect(alien.x).toBeGreaterThanOrEqual(0);
      expect(alien.x + 13).toBeLessThanOrEqual(GRID_COLS);
      expect(alien.y).toBeLessThan(HEAD_SAFE_ROW);
    }
  });

  it('keeps a single active alien in bonus waves', () => {
    let id = 1;
    const aliens = createFormation(() => id++, () => 0.5, 'bonus');
    expect(aliens.filter((alien) => alien.active)).toHaveLength(1);
  });
});

describe('comboMultiplier', () => {
  it('starts at x1 and caps at x4', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(2);
    expect(comboMultiplier(3)).toBe(3);
    expect(comboMultiplier(4)).toBe(4);
    expect(comboMultiplier(10)).toBe(4);
  });
});

describe('addTimeWithCap', () => {
  it('adds time rewards without exceeding the cap', () => {
    expect(addTimeWithCap(50, 1)).toBe(51);
    expect(addTimeWithCap(98, 3)).toBe(99);
  });
});

describe('calculatePoints', () => {
  it('combines bonus-wave, combo, and double-point multipliers', () => {
    expect(calculatePoints(1, 1, false)).toBe(1);
    expect(calculatePoints(5, 2, false)).toBe(10);
    expect(calculatePoints(5, 2, true)).toBe(20);
  });
});

describe('consumeTimeBonus', () => {
  it('limits time rewards to the remaining bonus budget', () => {
    expect(consumeTimeBonus(15, 1)).toEqual({ granted: 1, remaining: 14 });
    expect(consumeTimeBonus(2, 3)).toEqual({ granted: 2, remaining: 0 });
    expect(consumeTimeBonus(0, 3)).toEqual({ granted: 0, remaining: 0 });
  });
});
