import type { GameMode } from '../shared/protocol';

export const GRID_COLS = 128;
export const GRID_ROWS = 80;
export const CELL_SIZE = 8;
export const CELL_COUNT = GRID_COLS * GRID_ROWS;
export const HEAD_SAFE_ROW = 24;

export type GamePhase = 'idle' | 'countdown' | 'playing' | 'intermission' | 'gameover';

export interface Alien {
  id: number;
  x: number;
  y: number;
  type: number;
  active: boolean;
}

export interface HandPoint {
  x: number;
  y: number;
}

export interface HandState {
  available: boolean;
  active: boolean;
  cursor: HandPoint | null;
  points: HandPoint[];
}

export type PowerupType = 'freeze' | 'double' | 'pulse' | 'time';

export type WaveModifier = 'standard' | 'drift' | 'restless' | 'scattered' | 'bonus';

export type ControlMode = 'hands' | 'silhouette';

export interface EffectSettings {
  shake: boolean;
  hitStop: boolean;
  controlMode: ControlMode;
}

export interface ComboSnapshot {
  multiplier: number;
  remaining: number;
  window: number;
}

export interface Shockwave {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface Banner {
  text: string;
  remaining: number;
}

export interface PowerupSnapshot {
  id: number;
  type: PowerupType;
  x: number;
  y: number;
  collectionProgress: number;
  remaining: number;
}

export interface PowerupEffectsSnapshot {
  freeze: number;
  double: number;
}

export interface CollectedPowerup {
  type: PowerupType;
  x: number;
  y: number;
}

export interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface GameSnapshot {
  mode: GameMode;
  phase: GamePhase;
  score: number;
  round: number;
  timeLeft: number;
  countdown: number;
  motionLevel: number;
  waveArming: number;
  blueJump: BlueJumpSnapshot | null;
  hand: HandState;
  powerup: PowerupSnapshot | null;
  powerupEffects: PowerupEffectsSnapshot;
  combo: ComboSnapshot;
  waveModifier: WaveModifier;
  shockwaves: Shockwave[];
  floatingTexts: FloatingText[];
  banner: Banner | null;
  shake: { x: number; y: number };
  timeBonusRemaining: number;
}

export interface BlueJumpSnapshot {
  fromId: number;
  toId: number;
  progress: number;
  targetX?: number;
  targetY?: number;
}

export interface GameResult {
  mode: GameMode;
  score: number;
  round: number;
}
