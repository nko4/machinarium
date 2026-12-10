import type { Alien, HandPoint } from './types';
import { GRID_COLS } from './types';

export const HAND_HIT_RADIUS = 0.75;

export function findAliensHitByCells(
  aliens: readonly Alien[],
  activeCells: readonly number[],
): Set<number> {
  const hits = new Set<number>();

  for (const cell of activeCells) {
    const column = cell % GRID_COLS;
    const row = Math.floor(cell / GRID_COLS);
    addHitsForCell(aliens, column, row, hits);
  }

  return hits;
}

export function findAliensHitByPoints(
  aliens: readonly Alien[],
  points: readonly HandPoint[],
  radius = HAND_HIT_RADIUS,
): Set<number> {
  const hits = new Set<number>();

  for (const point of points) {
    for (const alien of aliens) {
      if (hits.has(alien.id)) continue;
      if (
        point.x >= alien.x - radius &&
        point.x < alien.x + 13 + radius &&
        point.y > alien.y - 9 - radius &&
        point.y <= alien.y + radius
      ) {
        hits.add(alien.id);
      }
    }
  }

  return hits;
}

function addHitsForCell(
  aliens: readonly Alien[],
  column: number,
  row: number,
  hits: Set<number>,
): void {
  for (const alien of aliens) {
    if (hits.has(alien.id)) continue;
    if (
      column >= alien.x &&
      column < alien.x + 13 &&
      row > alien.y - 9 &&
      row <= alien.y
    ) {
      hits.add(alien.id);
    }
  }
}
