import type { HandPoint } from './types';
import { GRID_COLS, GRID_ROWS } from './types';

export interface NormalizedLandmark {
  x: number;
  y: number;
}

export const PALM_LANDMARK_INDICES = [0, 5, 9, 13, 17] as const;
export const FINGERTIP_LANDMARK_INDICES = [4, 8, 12, 16, 20] as const;

export function landmarkToGrid(x: number, y: number): HandPoint {
  const clampedX = Math.min(1, Math.max(0, x));
  const clampedY = Math.min(1, Math.max(0, y));

  // The camera is mirrored so the player sees themselves as in a mirror.
  return {
    x: (1 - clampedX) * GRID_COLS,
    y: clampedY * GRID_ROWS,
  };
}

export function averageLandmarks(
  landmarks: readonly NormalizedLandmark[],
  indices: readonly number[],
): HandPoint | null {
  let x = 0;
  let y = 0;
  let count = 0;

  for (const index of indices) {
    const landmark = landmarks[index];
    if (!landmark) continue;
    x += landmark.x;
    y += landmark.y;
    count++;
  }

  return count > 0 ? landmarkToGrid(x / count, y / count) : null;
}

export function handToPoints(landmarks: readonly NormalizedLandmark[]): HandPoint[] {
  const palm = averageLandmarks(landmarks, PALM_LANDMARK_INDICES);
  const fingertips = FINGERTIP_LANDMARK_INDICES.map((index) => landmarks[index])
    .filter((landmark): landmark is NormalizedLandmark => landmark !== undefined)
    .map((landmark) => landmarkToGrid(landmark.x, landmark.y));

  return palm ? [palm, ...fingertips] : fingertips;
}

export function smoothPoint(
  previous: HandPoint,
  current: HandPoint,
  amount = 0.45,
): HandPoint {
  const factor = Math.min(1, Math.max(0, amount));
  return {
    x: previous.x + (current.x - previous.x) * factor,
    y: previous.y + (current.y - previous.y) * factor,
  };
}
