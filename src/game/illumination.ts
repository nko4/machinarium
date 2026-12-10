export interface IlluminationOptions {
  pixelThreshold: number;
  minChangedRatio: number;
  minDirectionality: number;
  regionColumns: number;
  regionRows: number;
  regionMinChangedRatio: number;
  regionMinDirectionality: number;
}

export const DEFAULT_ILLUMINATION_OPTIONS: IlluminationOptions = {
  pixelThreshold: 30,
  minChangedRatio: 0.15,
  minDirectionality: 0.75,
  regionColumns: 4,
  regionRows: 3,
  regionMinChangedRatio: 0.3,
  regionMinDirectionality: 0.85,
};

interface ChangeStats {
  total: number;
  changed: number;
  signed: number;
  absolute: number;
}

function createStats(): ChangeStats {
  return { total: 0, changed: 0, signed: 0, absolute: 0 };
}

function accumulate(stats: ChangeStats, difference: number, threshold: number): void {
  const magnitude = Math.abs(difference);
  stats.total++;
  if (magnitude > threshold) stats.changed++;
  stats.signed += difference;
  stats.absolute += magnitude;
}

function matchesIllumination(
  stats: ChangeStats,
  minChangedRatio: number,
  minDirectionality: number,
): boolean {
  if (stats.total === 0 || stats.absolute === 0) return false;
  const changedRatio = stats.changed / stats.total;
  const directionality = Math.abs(stats.signed) / stats.absolute;
  return changedRatio >= minChangedRatio && directionality >= minDirectionality;
}

/**
 * Detects lighting changes, such as a flash or an exposure change.
 *
 * A flash changes many pixels in the same direction. Moving a hand, on the
 * other hand, produces positive and negative differences: some areas are
 * covered while others are revealed. Directionality distinguishes both cases.
 * In addition to the full frame, regions are evaluated to detect local flashes
 * that only light up part of the room.
 */
export function isBroadIlluminationChange(
  current: Uint8Array,
  previous: Uint8Array,
  options: IlluminationOptions = DEFAULT_ILLUMINATION_OPTIONS,
  width?: number,
  height?: number,
): boolean {
  if (current.length !== previous.length || current.length === 0) return false;

  const global = createStats();
  const hasRegions =
    width !== undefined &&
    height !== undefined &&
    width > 0 &&
    height > 0 &&
    width * height === current.length;
  const regions = hasRegions
    ? Array.from({ length: options.regionColumns * options.regionRows }, createStats)
    : [];

  for (let index = 0; index < current.length; index++) {
    const difference = current[index] - previous[index];
    accumulate(global, difference, options.pixelThreshold);

    if (hasRegions && width !== undefined && height !== undefined) {
      const x = index % width;
      const y = Math.floor(index / width);
      const regionX = Math.min(
        options.regionColumns - 1,
        Math.floor((x * options.regionColumns) / width),
      );
      const regionY = Math.min(
        options.regionRows - 1,
        Math.floor((y * options.regionRows) / height),
      );
      accumulate(
        regions[regionY * options.regionColumns + regionX],
        difference,
        options.pixelThreshold,
      );
    }
  }

  if (matchesIllumination(global, options.minChangedRatio, options.minDirectionality)) {
    return true;
  }

  return regions.some((region) =>
    matchesIllumination(
      region,
      options.regionMinChangedRatio,
      options.regionMinDirectionality,
    ),
  );
}
