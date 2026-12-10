import { describe, expect, it } from 'vitest';
import { ambientParticleCount } from '../src/game/ambient';

describe('ambientParticleCount', () => {
  it('keeps the particle count within a subtle, bounded range', () => {
    expect(ambientParticleCount(375, 667)).toBe(220);
    expect(ambientParticleCount(1280, 720)).toBe(283);
    expect(ambientParticleCount(1920, 1080)).toBe(560);
  });
});
