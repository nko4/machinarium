import { describe, expect, it } from 'vitest';
import { isBroadIlluminationChange } from '../src/game/illumination';

function solidFrame(value: number, size = 10_000): Uint8Array {
  return new Uint8Array(size).fill(value);
}

describe('isBroadIlluminationChange', () => {
  it('does not flag two stable frames as an illumination change', () => {
    const frame = solidFrame(90);
    expect(isBroadIlluminationChange(frame, frame)).toBe(false);
  });

  it('detects a flash that brightens the whole scene', () => {
    const previous = solidFrame(70);
    const current = solidFrame(150);
    expect(isBroadIlluminationChange(current, previous)).toBe(true);
  });

  it('also detects a broad exposure change toward darkness', () => {
    const previous = solidFrame(170);
    const current = solidFrame(60);
    expect(isBroadIlluminationChange(current, previous)).toBe(true);
  });

  it('does not confuse bidirectional changes with a flash', () => {
    const previous = solidFrame(80);
    const current = solidFrame(80);

    // A pattern with areas that brighten and darken within each region:
    // there is a lot of difference, but no dominant lighting direction.
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        const bright = (Math.floor(x / 10) + Math.floor(y / 10)) % 2 === 0;
        current[y * 100 + x] = bright ? 150 : 10;
      }
    }

    expect(isBroadIlluminationChange(current, previous, undefined, 100, 100)).toBe(false);
  });

  it('ignores small changes below the motion threshold', () => {
    const previous = solidFrame(100);
    const current = solidFrame(110);
    expect(isBroadIlluminationChange(current, previous)).toBe(false);
  });

  it('detects a localized flash covering a large part of the frame', () => {
    const previous = solidFrame(80);
    const current = solidFrame(80);
    current.fill(180, 0, current.length * 0.2);
    expect(isBroadIlluminationChange(current, previous)).toBe(true);
  });

  it('detects a small flash using regional analysis', () => {
    const previous = solidFrame(80);
    const current = solidFrame(80);

    for (let y = 0; y < 20; y++) {
      current.fill(180, y * 100, y * 100 + 20);
    }

    // Only 4% of the frame changes: global analysis is not enough, but the
    // top-left region where the flash happened is.
    expect(isBroadIlluminationChange(current, previous)).toBe(false);
    expect(isBroadIlluminationChange(current, previous, undefined, 100, 100)).toBe(true);
  });
});
