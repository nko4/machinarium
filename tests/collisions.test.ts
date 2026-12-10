import { describe, expect, it } from 'vitest';
import { findAliensHitByCells, findAliensHitByPoints } from '../src/game/collisions';
import type { Alien } from '../src/game/types';
import { GRID_COLS } from '../src/game/types';

const aliens: Alien[] = [
  { id: 1, x: 20, y: 18, type: 0, active: true },
  { id: 2, x: 60, y: 29, type: 1, active: false },
];

describe('findAliensHitByCells', () => {
  it('detects a motion cell inside an alien', () => {
    const hits = findAliensHitByCells(aliens, [12 * GRID_COLS + 24]);
    expect([...hits]).toEqual([1]);
  });

  it('ignores cells outside the aliens', () => {
    expect(findAliensHitByCells(aliens, [40 * GRID_COLS + 100]).size).toBe(0);
  });
});

describe('findAliensHitByPoints', () => {
  it('uses precise hand points instead of the whole silhouette', () => {
    const hits = findAliensHitByPoints(aliens, [{ x: 24, y: 14 }]);
    expect([...hits]).toEqual([1]);
  });

  it('does not hit an alien when the tracked hand is elsewhere', () => {
    expect(findAliensHitByPoints(aliens, [{ x: 100, y: 60 }]).size).toBe(0);
  });

  it('can hit multiple aliens with different hand points', () => {
    const hits = findAliensHitByPoints(aliens, [
      { x: 24, y: 14 },
      { x: 64, y: 25 },
    ]);
    expect([...hits].sort()).toEqual([1, 2]);
  });
});
