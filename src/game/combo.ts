import type { ComboSnapshot } from './types';

export const COMBO_WINDOW = 4;

export interface ComboState {
  count: number;
  remaining: number;
}

export function createCombo(): ComboState {
  return { count: 0, remaining: 0 };
}

export function tickCombo(state: ComboState, delta: number): ComboState {
  if (state.remaining <= 0) return state;

  const remaining = Math.max(0, state.remaining - delta);
  return remaining === 0 ? createCombo() : { ...state, remaining };
}

export function registerComboHit(state: ComboState): ComboState {
  return {
    count: state.remaining > 0 ? state.count + 1 : 1,
    remaining: COMBO_WINDOW,
  };
}

export function comboMultiplier(comboCount: number): number {
  return Math.min(4, Math.max(1, comboCount));
}

export function comboSnapshot(state: ComboState): ComboSnapshot {
  return {
    multiplier: comboMultiplier(state.count),
    remaining: state.remaining,
    window: COMBO_WINDOW,
  };
}
