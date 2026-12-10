import { describe, expect, it } from 'vitest';
import { isValidMode, sanitizeName, ScoreStore } from '../src/server/scores';

describe('score validation', () => {
  it('trims names and limits their length', () => {
    expect(sanitizeName('  Ada  ')).toBe('Ada');
    expect(sanitizeName('')).toBe('Anonymous');
    expect(sanitizeName(undefined)).toBe('Anonymous');
    expect(sanitizeName('a'.repeat(40))).toHaveLength(16);
    expect(sanitizeName('hello\u0000world')).toBe('helloworld');
  });

  it('only accepts the defined game modes', () => {
    expect(isValidMode('classic')).toBe(true);
    expect(isValidMode('timeAttack')).toBe(true);
    expect(isValidMode('other')).toBe(false);
  });
});

describe('ScoreStore', () => {
  it('sorts the leaderboard from highest to lowest score', () => {
    const store = new ScoreStore(':memory:');
    store.add('Ada', 12, 'classic');
    store.add('Grace', 25, 'timeAttack');
    store.add('Linus', 8, 'classic');

    expect(store.list().map((entry) => [entry.name, entry.score])).toEqual([
      ['Grace', 25],
      ['Ada', 12],
      ['Linus', 8],
    ]);

    store.close();
  });
});
