import { describe, expect, it } from 'vitest';
import {
  comboMultiplier,
  comboSnapshot,
  createCombo,
  registerComboHit,
  tickCombo,
} from '../src/game/combo';

describe('combo', () => {
  it('starts at x1 and progresses to x4', () => {
    let combo = createCombo();
    expect(comboSnapshot(combo).multiplier).toBe(1);

    combo = registerComboHit(combo);
    expect(comboSnapshot(combo).multiplier).toBe(1);
    combo = registerComboHit(combo);
    expect(comboSnapshot(combo).multiplier).toBe(2);
    combo = registerComboHit(combo);
    expect(comboSnapshot(combo).multiplier).toBe(3);
    combo = registerComboHit(combo);
    expect(comboSnapshot(combo).multiplier).toBe(4);
    combo = registerComboHit(combo);
    expect(comboSnapshot(combo).multiplier).toBe(4);
  });

  it('resets when the combo window expires', () => {
    const combo = registerComboHit(registerComboHit(createCombo()));
    const expired = tickCombo(combo, 4.1);

    expect(expired.count).toBe(0);
    expect(expired.remaining).toBe(0);
    expect(comboMultiplier(expired.count)).toBe(1);
  });

  it('does not reset while time remains', () => {
    const combo = registerComboHit(registerComboHit(createCombo()));
    const ticked = tickCombo(combo, 1);

    expect(ticked.count).toBe(2);
    expect(ticked.remaining).toBe(3);
  });
});
