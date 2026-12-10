import type { GameMode } from '../shared/protocol';
import type {
  CollectedPowerup,
  HandState,
  PowerupEffectsSnapshot,
  PowerupSnapshot,
  PowerupType,
} from './types';
import { GRID_COLS, GRID_ROWS, HEAD_SAFE_ROW } from './types';

export const POWERUP_LIFETIME = 8;
export const POWERUP_COOLDOWN = 6;
export const POWERUP_COLLECTION_SECONDS = 0.25;

const POWERUP_SIZE = 8;
const COLLECTION_RADIUS = 7;

interface ActivePowerup {
  id: number;
  type: PowerupType;
  x: number;
  y: number;
  age: number;
  collection: number;
}

export class PowerupManager {
  private activePowerup: ActivePowerup | null = null;
  private cooldown = 2;
  private freezeRemaining = 0;
  private doubleRemaining = 0;
  private nextId = 1;

  constructor(private readonly random: () => number = Math.random) {}

  reset(): void {
    this.activePowerup = null;
    this.cooldown = 2;
    this.freezeRemaining = 0;
    this.doubleRemaining = 0;
    this.nextId = 1;
  }

  get effects(): PowerupEffectsSnapshot {
    return {
      freeze: this.freezeRemaining,
      double: this.doubleRemaining,
    };
  }

  get snapshot(): PowerupSnapshot | null {
    if (!this.activePowerup) return null;
    return {
      id: this.activePowerup.id,
      type: this.activePowerup.type,
      x: this.activePowerup.x,
      y: this.activePowerup.y,
      collectionProgress: Math.min(1, this.activePowerup.collection / POWERUP_COLLECTION_SECONDS),
      remaining: Math.max(0, POWERUP_LIFETIME - this.activePowerup.age),
    };
  }

  update(
    delta: number,
    hand: HandState,
    canSpawn: boolean,
    mode: GameMode,
    allowTimeBonus = true,
  ): CollectedPowerup | null {
    this.freezeRemaining = Math.max(0, this.freezeRemaining - delta);
    this.doubleRemaining = Math.max(0, this.doubleRemaining - delta);

    if (!hand.available) {
      this.activePowerup = null;
      return null;
    }

    if (this.activePowerup) {
      this.activePowerup.age += delta;
      if (this.activePowerup.age >= POWERUP_LIFETIME) {
        this.activePowerup = null;
        this.cooldown = POWERUP_COOLDOWN;
        return null;
      }

      const center = this.center(this.activePowerup);
      const touching = hand.active && hand.points.some((point) => {
        const dx = point.x - center.x;
        const dy = point.y - center.y;
        return dx * dx + dy * dy <= COLLECTION_RADIUS * COLLECTION_RADIUS;
      });

      if (touching) {
        this.activePowerup.collection += delta;
      } else {
        this.activePowerup.collection = Math.max(0, this.activePowerup.collection - delta * 1.5);
      }

      if (this.activePowerup.collection >= POWERUP_COLLECTION_SECONDS) {
        const collected = {
          type: this.activePowerup.type,
          x: center.x,
          y: center.y,
        };
        this.applyCollectedEffect(collected.type);
        this.activePowerup = null;
        this.cooldown = POWERUP_COOLDOWN;
        return collected;
      }

      return null;
    }

    this.cooldown -= delta;
    if (canSpawn && this.cooldown <= 0) {
      this.spawn(mode, allowTimeBonus);
    }
    return null;
  }

  private spawn(mode: GameMode, allowTimeBonus: boolean): void {
    let types: PowerupType[] = ['freeze', 'double', 'pulse'];
    if (mode === 'timeAttack' && allowTimeBonus) {
      types = ['freeze', 'double', 'pulse', 'time'];
    }
    const type = types[Math.floor(this.random() * types.length)];
    const leftSide = this.random() < 0.5;
    const x = leftSide
      ? 4 + Math.floor(this.random() * 15)
      : GRID_COLS - 24 + Math.floor(this.random() * 13);
    const y = HEAD_SAFE_ROW + 8 + Math.floor(this.random() * (GRID_ROWS - HEAD_SAFE_ROW - 24));

    this.activePowerup = {
      id: this.nextId++,
      type,
      x,
      y,
      age: 0,
      collection: 0,
    };
  }

  private center(powerup: ActivePowerup): { x: number; y: number } {
    return {
      x: powerup.x + POWERUP_SIZE / 2,
      y: powerup.y + POWERUP_SIZE / 2,
    };
  }

  private applyCollectedEffect(type: PowerupType): void {
    if (type === 'freeze') this.freezeRemaining = 4;
    if (type === 'double') this.doubleRemaining = 5;
  }
}
