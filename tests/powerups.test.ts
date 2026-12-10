import { describe, expect, it } from 'vitest';
import { PowerupManager } from '../src/game/powerups';
import type { HandState } from '../src/game/types';
import { GRID_COLS, HEAD_SAFE_ROW } from '../src/game/types';

const unavailableHand: HandState = {
  available: false,
  active: false,
  cursor: null,
  points: [],
};

const availableHand: HandState = {
  available: true,
  active: false,
  cursor: null,
  points: [],
};

function spawnPowerup(manager: PowerupManager): NonNullable<PowerupManager['snapshot']> {
  manager.update(2.1, availableHand, true, 'classic');
  const powerup = manager.snapshot;
  if (!powerup) throw new Error('Expected a power-up to spawn');
  return powerup;
}

describe('PowerupManager', () => {
  it('does not spawn power-ups when hand tracking is unavailable', () => {
    const manager = new PowerupManager(() => 0.1);
    manager.update(10, unavailableHand, true, 'classic');
    expect(manager.snapshot).toBeNull();
  });

  it('spawns only in the lateral lanes below the head-safe line', () => {
    const manager = new PowerupManager(() => 0.1);
    const powerup = spawnPowerup(manager);

    expect(powerup.x).toBeLessThan(GRID_COLS / 2);
    expect(powerup.y).toBeGreaterThan(HEAD_SAFE_ROW);
  });

  it('can spawn on the right lateral lane', () => {
    const manager = new PowerupManager(() => 0.9);
    manager.update(2.1, availableHand, true, 'timeAttack');
    expect(manager.snapshot?.x).toBeGreaterThan(GRID_COLS / 2);
  });

  it('does not spawn while a wave is arming', () => {
    const manager = new PowerupManager(() => 0.1);
    manager.update(10, availableHand, false, 'classic');
    expect(manager.snapshot).toBeNull();
  });

  it('expires after its lifetime and starts a cooldown', () => {
    const manager = new PowerupManager(() => 0.1);
    spawnPowerup(manager);
    manager.update(8.1, availableHand, true, 'classic');
    expect(manager.snapshot).toBeNull();
  });

  it('does not offer a time power-up after the bonus budget is exhausted', () => {
    const manager = new PowerupManager(() => 0.9);
    manager.update(2.1, availableHand, true, 'timeAttack', false);
    expect(manager.snapshot?.type).not.toBe('time');
  });

  it('cannot be collected by motion alone', () => {
    const manager = new PowerupManager(() => 0.1);
    const powerup = spawnPowerup(manager);
    const motionOnlyHand: HandState = {
      available: true,
      active: false,
      cursor: null,
      points: [{ x: powerup.x + 4, y: powerup.y + 4 }],
    };

    expect(manager.update(1, motionOnlyHand, true, 'classic')).toBeNull();
    expect(manager.snapshot?.collectionProgress).toBe(0);
  });

  it('collects after a tracked hand stays on it for 250 ms', () => {
    const manager = new PowerupManager(() => 0.1);
    const powerup = spawnPowerup(manager);
    const trackingHand: HandState = {
      available: true,
      active: true,
      cursor: { x: powerup.x + 4, y: powerup.y + 4 },
      points: [{ x: powerup.x + 4, y: powerup.y + 4 }],
    };

    const collected = manager.update(0.26, trackingHand, true, 'classic');
    expect(collected?.type).toBe('freeze');
    expect(manager.snapshot).toBeNull();
  });

  it('loses collection progress when tracking is lost', () => {
    const manager = new PowerupManager(() => 0.1);
    const powerup = spawnPowerup(manager);
    const center = { x: powerup.x + 4, y: powerup.y + 4 };
    const trackingHand: HandState = {
      available: true,
      active: true,
      cursor: center,
      points: [center],
    };

    manager.update(0.1, trackingHand, true, 'classic');
    expect(manager.snapshot?.collectionProgress).toBeGreaterThan(0);

    manager.update(0.1, availableHand, true, 'classic');
    expect(manager.snapshot?.collectionProgress).toBe(0);
  });
});
