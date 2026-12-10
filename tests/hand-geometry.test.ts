import { describe, expect, it } from 'vitest';
import {
  handToPoints,
  landmarkToGrid,
  smoothPoint,
} from '../src/game/hand-geometry';
import { GRID_COLS, GRID_ROWS } from '../src/game/types';

describe('landmarkToGrid', () => {
  it('mirrors the camera horizontally and maps to grid coordinates', () => {
    expect(landmarkToGrid(0, 0)).toEqual({ x: GRID_COLS, y: 0 });
    expect(landmarkToGrid(1, 1)).toEqual({ x: 0, y: GRID_ROWS });
    expect(landmarkToGrid(0.5, 0.5)).toEqual({ x: GRID_COLS / 2, y: GRID_ROWS / 2 });
  });

  it('clamps landmarks to the camera bounds', () => {
    expect(landmarkToGrid(-1, 2)).toEqual({ x: GRID_COLS, y: GRID_ROWS });
    expect(landmarkToGrid(2, -1)).toEqual({ x: 0, y: 0 });
  });
});

describe('handToPoints', () => {
  it('returns the palm plus five fingertips', () => {
    const landmarks = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    const points = handToPoints(landmarks);

    expect(points).toHaveLength(6);
    expect(points[0]).toEqual({ x: GRID_COLS / 2, y: GRID_ROWS / 2 });
  });
});

describe('smoothPoint', () => {
  it('interpolates between the previous and current position', () => {
    expect(smoothPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 0.5)).toEqual({ x: 5, y: 10 });
  });

  it('does not overshoot when the smoothing amount is outside the valid range', () => {
    expect(smoothPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, 2)).toEqual({ x: 10, y: 20 });
    expect(smoothPoint({ x: 0, y: 0 }, { x: 10, y: 20 }, -1)).toEqual({ x: 0, y: 0 });
  });
});
