import { describe, expect, it } from 'vitest';
import {
  chooseBlueJumpTarget,
  chooseLoneAlienDestination,
  createFormation,
} from '../src/game/game';
import type { Alien } from '../src/game/types';
import { CELL_COUNT, GRID_COLS, HEAD_SAFE_ROW } from '../src/game/types';

describe('createFormation', () => {
  it('creates two rows of nine aliens with a single active target', () => {
    let id = 1;
    const aliens = createFormation(() => id++);

    expect(aliens).toHaveLength(18);
    expect(aliens.filter((alien) => alien.active)).toHaveLength(1);
    expect(new Set(aliens.map((alien) => alien.id)).size).toBe(18);
  });

  it('keeps every sprite inside the grid', () => {
    let id = 1;
    const aliens = createFormation(() => id++);

    for (const alien of aliens) {
      expect(alien.x).toBeGreaterThanOrEqual(0);
      expect(alien.x + 13).toBeLessThanOrEqual(GRID_COLS);
      expect(alien.y).toBeGreaterThanOrEqual(0);
      expect(alien.y).toBeLessThan(HEAD_SAFE_ROW);
      expect(alien.type).toBeGreaterThanOrEqual(0);
      expect(alien.type).toBeLessThan(3);
    }
  });

  it('reproduces a formation with a deterministic generator', () => {
    const createRandom = () => {
      let seed = 42;
      return () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x100000000;
      };
    };
    let firstId = 1;
    let secondId = 1;

    expect(createFormation(() => firstId++, createRandom())).toEqual(
      createFormation(() => secondId++, createRandom()),
    );
  });
});

describe('blue alien jumps', () => {
  const aliens: Alien[] = [
    { id: 1, x: 6, y: 9, type: 0, active: true },
    { id: 2, x: 19, y: 9, type: 1, active: false },
    { id: 3, x: 60, y: 20, type: 2, active: false },
  ];

  it('prefers a distant target different from the current blue alien', () => {
    const target = chooseBlueJumpTarget(aliens, 1, new Uint8Array(CELL_COUNT), () => 0);
    expect(target?.id).toBe(3);
  });

  it('does not jump to an alien covered by the player silhouette', () => {
    const motionMask = new Uint8Array(CELL_COUNT);
    for (let row = 12; row <= 20; row++) {
      for (let column = 60; column <= 72; column++) {
        motionMask[row * GRID_COLS + column] = 1;
      }
    }

    const target = chooseBlueJumpTarget(aliens, 1, motionMask, () => 0);
    expect(target?.id).toBe(2);
  });

  it('waits when no destination is free of motion', () => {
    const motionMask = new Uint8Array(CELL_COUNT).fill(1);
    expect(chooseBlueJumpTarget(aliens, 1, motionMask)).toBeNull();
  });

  it('moves the last alien to an empty formation slot', () => {
    const destination = chooseLoneAlienDestination(
      aliens[0],
      new Uint8Array(CELL_COUNT),
      () => 0,
    );
    expect(destination).toEqual({ x: 32, y: 9 });
  });

  it('avoids a position occupied by the silhouette for the last alien', () => {
    const motionMask = new Uint8Array(CELL_COUNT);
    for (let row = 1; row <= 9; row++) {
      for (let column = 32; column <= 44; column++) {
        motionMask[row * GRID_COLS + column] = 1;
      }
    }

    const destination = chooseLoneAlienDestination(aliens[0], motionMask, () => 0);
    expect(destination).not.toEqual({ x: 32, y: 9 });
  });
});
