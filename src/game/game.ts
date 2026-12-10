import { CLASSIC_ROUNDS, TIME_ATTACK_BONUS_BUDGET, TIME_ATTACK_SECONDS } from '../shared/protocol';
import type { AudioManager } from './audio';
import {
  comboMultiplier,
  comboSnapshot,
  createCombo,
  registerComboHit,
  tickCombo,
} from './combo';
import { findAliensHitByCells, findAliensHitByPoints } from './collisions';
import { INVADER_HEIGHT, INVADER_WIDTH, INVADERS } from './invaders';
import type { HandTracker } from './hands';
import { MotionDetector } from './motion';
import { PowerupManager } from './powerups';
import { Renderer } from './renderer';
import type {
  Alien,
  Banner,
  BlueJumpSnapshot,
  CollectedPowerup,
  EffectSettings,
  FloatingText,
  GameResult,
  GameSnapshot,
  HandPoint,
  Particle,
  Shockwave,
  WaveModifier,
} from './types';
import { CELL_COUNT, GRID_COLS, GRID_ROWS } from './types';

const INTERMISSION_SECONDS = 1.4;
const FIRST_COUNTDOWN_SECONDS = 5;
const WAVE_ARMING_SECONDS = 1.1;
const BLUE_MOVE_THRESHOLD = 5;
const BLUE_MOVE_INTERVAL = 2;
const BLUE_MOVE_LAST_INTERVAL = 1.3;
const BLUE_MOVE_TELEGRAPH = 0.35;
const HIT_STOP_SECONDS = 0.06;
const SHAKE_SECONDS = 0.18;
const SLOW_MOTION_SECONDS = 0.25;

const WAVE_MODIFIERS: readonly WaveModifier[] = ['drift', 'restless', 'scattered', 'bonus'];
const MODIFIER_LABELS: Record<WaveModifier, string> = {
  standard: 'STANDARD',
  drift: 'DRIFT',
  restless: 'RESTLESS BLUE',
  scattered: 'SCATTERED',
  bonus: 'BONUS WAVE',
};

interface ActiveBlueJump extends Omit<BlueJumpSnapshot, 'progress'> {
  elapsed: number;
  duration: number;
}

function isAreaInMotion(x: number, y: number, motionMask: Uint8Array): boolean {
  for (let row = Math.max(0, y - 8); row <= Math.min(GRID_ROWS - 1, y); row++) {
    for (let column = Math.max(0, x); column <= Math.min(GRID_COLS - 1, x + 12); column++) {
      if (motionMask[row * GRID_COLS + column] === 1) return true;
    }
  }
  return false;
}

export function chooseBlueJumpTarget(
  aliens: readonly Alien[],
  currentId: number,
  motionMask: Uint8Array,
  random: () => number = Math.random,
): Alien | null {
  const current = aliens.find((alien) => alien.id === currentId);
  if (!current) return null;

  const candidates = aliens.filter(
    (alien) => alien.id !== currentId && !isAreaInMotion(alien.x, alien.y, motionMask),
  );
  if (candidates.length === 0) return null;

  const distant = candidates.filter(
    (alien) => Math.abs(alien.x - current.x) >= INVADER_WIDTH * 2,
  );
  const pool = distant.length > 0 ? distant : candidates;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

export function chooseLoneAlienDestination(
  alien: Alien,
  motionMask: Uint8Array,
  random: () => number = Math.random,
): { x: number; y: number } | null {
  const candidates: { x: number; y: number }[] = [];

  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 9; column++) {
      const x = 6 + column * 13;
      const y = 9 + row * 11;
      if (x === alien.x && y === alien.y) continue;
      if (isAreaInMotion(x, y, motionMask)) continue;
      candidates.push({ x, y });
    }
  }

  if (candidates.length === 0) return null;

  const distant = candidates.filter(
    (candidate) => Math.abs(candidate.x - alien.x) >= INVADER_WIDTH * 2,
  );
  const pool = distant.length > 0 ? distant : candidates;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

function blueMoveInterval(remaining: number, modifier: WaveModifier): number {
  if (remaining === 1) return BLUE_MOVE_LAST_INTERVAL;
  return modifier === 'restless' ? 1.5 : BLUE_MOVE_INTERVAL;
}

export function waveModifierForRound(round: number): WaveModifier {
  if (round <= 2) return 'standard';
  return WAVE_MODIFIERS[(round - 3) % WAVE_MODIFIERS.length];
}

export { comboMultiplier };

export function addTimeWithCap(current: number, amount: number, cap = 99): number {
  return Math.min(cap, current + amount);
}

export function consumeTimeBonus(
  remaining: number,
  amount: number,
): { granted: number; remaining: number } {
  const granted = Math.max(0, Math.min(remaining, amount));
  return { granted, remaining: Math.max(0, remaining - granted) };
}

export function calculatePoints(
  basePoints: number,
  multiplier: number,
  doubleActive: boolean,
): number {
  return basePoints * multiplier * (doubleActive ? 2 : 1);
}

export function createFormation(
  nextId: () => number,
  random: () => number = Math.random,
  modifier: WaveModifier = 'standard',
): Alien[] {
  const aliens: Alien[] = [];
  const highlighted = Math.floor(random() * 18);

  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 9; column++) {
      const index = row * 9 + column;
      const x = modifier === 'scattered' && row === 1 ? column * 13 : 6 + column * 13;
      aliens.push({
        id: nextId(),
        x,
        y: 9 + row * 11,
        type: Math.floor(random() * 3),
        active: index === highlighted,
      });
    }
  }

  return aliens;
}

export class Game {
  private readonly motionDetector: MotionDetector;
  private readonly renderer: Renderer;
  private readonly powerups = new PowerupManager();
  private combo = createCombo();
  private shockwaves: Shockwave[] = [];
  private floatingTexts: FloatingText[] = [];
  private banner: Banner | null = null;
  private hitStopRemaining = 0;
  private shakeRemaining = 0;
  private slowMotionRemaining = 0;
  private driftTimer = 0;
  private driftDirection = 1;
  private aliens: Alien[] = [];
  private particles: Particle[] = [];
  private motionMask: Uint8Array = new Uint8Array(CELL_COUNT);
  private animationFrame = 0;
  private lastFrameTime = 0;
  private nextId = 1;
  private phase: GameSnapshot['phase'] = 'idle';
  private score = 0;
  private round = 0;
  private timeLeft = TIME_ATTACK_SECONDS;
  private timeBonusRemaining = TIME_ATTACK_BONUS_BUDGET;
  private countdown = FIRST_COUNTDOWN_SECONDS;
  private intermission = 0;
  private motionLevel = 0;
  private waveArming = 0;
  private blueMoveTimer = 0;
  private blueJump: ActiveBlueJump | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly video: HTMLVideoElement,
    captureCanvas: HTMLCanvasElement,
    private readonly handTracker: HandTracker,
    private readonly effectSettings: EffectSettings,
    private readonly audio: AudioManager,
    private readonly onUpdate: (snapshot: GameSnapshot) => void,
    private readonly onGameOver: (result: GameResult) => void,
  ) {
    this.motionDetector = new MotionDetector(captureCanvas);
    this.renderer = new Renderer(canvas);
  }

  start(mode: GameSnapshot['mode']): void {
    this.stop();
    this.mode = mode;
    this.aliens = [];
    this.particles = [];
    this.motionMask = new Uint8Array(CELL_COUNT);
    this.nextId = 1;
    this.score = 0;
    this.round = 0;
    this.timeLeft = TIME_ATTACK_SECONDS;
    this.timeBonusRemaining = TIME_ATTACK_BONUS_BUDGET;
    this.countdown = FIRST_COUNTDOWN_SECONDS;
    this.motionLevel = 0;
    this.waveArming = 0;
    this.blueMoveTimer = 0;
    this.blueJump = null;
    this.combo = createCombo();
    this.shockwaves = [];
    this.floatingTexts = [];
    this.banner = null;
    this.hitStopRemaining = 0;
    this.shakeRemaining = 0;
    this.slowMotionRemaining = 0;
    this.driftTimer = 0;
    this.driftDirection = 1;
    this.phase = 'countdown';
    this.motionDetector.reset();
    this.handTracker.reset();
    this.powerups.reset();
    this.lastFrameTime = performance.now();
    this.emitUpdate();
    this.animationFrame = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.phase = 'idle';
  }

  private mode: GameSnapshot['mode'] = 'classic';

  private get waveModifier(): WaveModifier {
    return waveModifierForRound(this.round);
  }

  private frame = (now: number): void => {
    const rawDelta = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    if (this.slowMotionRemaining > 0) {
      this.slowMotionRemaining = Math.max(0, this.slowMotionRemaining - rawDelta);
    }
    const delta = this.slowMotionRemaining > 0 ? rawDelta * 0.35 : rawDelta;

    if (this.banner) {
      this.banner.remaining -= rawDelta;
      if (this.banner.remaining <= 0) this.banner = null;
    }
    if (this.shakeRemaining > 0) {
      this.shakeRemaining = Math.max(0, this.shakeRemaining - rawDelta);
    }

    this.update(delta);
    this.renderer.render(this.snapshot(), this.motionMask, this.aliens, this.particles);
    this.emitUpdate();

    if (this.phase !== 'gameover') {
      this.animationFrame = requestAnimationFrame(this.frame);
    } else {
      this.animationFrame = 0;
    }
  };

  private update(delta: number): void {
    this.handTracker.detect(this.video);
    this.updateVisualEffects(delta);

    if (this.phase === 'playing' && this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - delta);
      const motion = this.motionDetector.detect(this.video);
      if (motion) this.motionMask = motion.mask;
      return;
    }

    if (this.phase === 'countdown') {
      // Keep the silhouette visible so the player can get into position.
      const motion = this.motionDetector.detect(this.video);
      if (motion) this.motionMask = motion.mask;
      this.countdown -= delta;
      if (this.countdown <= 0) this.startWave();
      return;
    }

    if (this.phase === 'intermission') {
      const motion = this.motionDetector.detect(this.video);
      if (motion) this.motionMask = motion.mask;
      this.intermission -= delta;
      if (this.intermission <= 0) this.startWave();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.combo.remaining > 0) {
      this.combo = tickCombo(this.combo, delta);
    }

    if (this.mode === 'timeAttack' && this.waveArming <= 0) {
      this.timeLeft -= delta;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.endGame();
        return;
      }
    }

    const motion = this.motionDetector.detect(this.video);
    if (motion) {
      this.motionMask = motion.mask;
      this.motionLevel = motion.level;
      if (this.waveArming <= 0) {
        const hand = this.handTracker.current;
        if (this.effectSettings.controlMode === 'hands' && hand.available) {
          this.handleHandCollisions(hand.points);
        } else {
          this.handleMotionCollisions(motion.activeCells);
        }
      }
    }

    if (this.waveArming > 0) {
      this.waveArming = Math.max(0, this.waveArming - delta);
    } else {
      this.updateBlueMovement(delta);
      this.updateDrift(delta);
    }

    const collected = this.powerups.update(
      delta,
      this.handTracker.current,
      this.waveArming <= 0 && this.aliens.length > 0,
      this.mode,
      this.timeBonusRemaining > 0,
    );
    if (collected) this.applyPowerup(collected);

    this.updateParticles(delta);

    if (this.aliens.length === 0) {
      this.blueJump = null;
      this.driftTimer = 0;
      if (this.mode === 'classic' && this.round >= CLASSIC_ROUNDS) {
        this.endGame();
      } else {
        this.phase = 'intermission';
        this.intermission = INTERMISSION_SECONDS;
        this.motionMask.fill(0);
      }
    }
  }

  private startWave(): void {
    this.round++;
    const modifier = this.waveModifier;
    this.aliens = createFormation(() => this.nextId++, Math.random, modifier);
    this.waveArming = WAVE_ARMING_SECONDS;
    this.blueMoveTimer = 0;
    this.blueJump = null;
    this.driftTimer = 0;
    this.driftDirection = 1;
    this.banner = {
      text: modifier === 'standard' ? `ROUND ${this.round}` : MODIFIER_LABELS[modifier],
      remaining: 1.4,
    };
    this.phase = 'playing';
  }

  private handleMotionCollisions(activeCells: readonly number[]): void {
    this.resolveHits(findAliensHitByCells(this.aliens, activeCells));
  }

  private handleHandCollisions(points: readonly HandPoint[]): void {
    this.resolveHits(findAliensHitByPoints(this.aliens, points));
  }

  private resolveHits(hitAliens: Set<number>): void {
    if (hitAliens.size === 0 || this.aliens.length === 0) return;

    const activeAlien = this.aliens.find((alien) => alien.active);
    const activeAlienWasHit = activeAlien !== undefined && hitAliens.has(activeAlien.id);
    const destroyedAliens = this.aliens.filter((alien) => hitAliens.has(alien.id));
    this.aliens = this.aliens.filter((alien) => !hitAliens.has(alien.id));

    for (const alien of destroyedAliens) {
      this.createFragments(alien);
    }

    const jump = this.blueJump;
    if (jump) {
      const fromExists = this.aliens.some((alien) => alien.id === jump.fromId);
      const toExists = this.aliens.some((alien) => alien.id === jump.toId);
      if (!fromExists || !toExists) {
        this.blueJump = null;
        this.blueMoveTimer = blueMoveInterval(this.aliens.length, this.waveModifier);
      }
    }

    if (activeAlienWasHit && activeAlien) {
      this.registerBlueHit(activeAlien);
      this.blueJump = null;
      this.blueMoveTimer = blueMoveInterval(this.aliens.length, this.waveModifier);
      if (this.aliens.length > 0) {
        const nextActive = Math.floor(Math.random() * this.aliens.length);
        this.aliens[nextActive].active = true;
      } else {
        this.slowMotionRemaining = SLOW_MOTION_SECONDS;
        this.banner = { text: 'WAVE CLEAR', remaining: 1 };
        this.shockwaves.push({
          x: activeAlien.x + 6.5,
          y: activeAlien.y - 4,
          age: 0,
          duration: 0.55,
          maxRadius: 12,
          color: '#f4f1de',
        });
        if (this.mode === 'timeAttack') {
          this.awardTime(3, activeAlien.x + 6.5, activeAlien.y + 4);
        }
      }
    }
  }

  private registerBlueHit(alien: Alien): void {
    this.combo = registerComboHit(this.combo);
    const multiplier = comboMultiplier(this.combo.count);
    const basePoints = this.waveModifier === 'bonus' ? 5 : 1;
    const points = calculatePoints(
      basePoints,
      multiplier,
      this.powerups.effects.double > 0,
    );
    this.score += points;
    this.audio.playCoin(multiplier);

    this.addFloatingText(
      alien.x + 6.5,
      alien.y - 4,
      `+${points}`,
      multiplier > 1 ? '#fbbf24' : '#f4f1de',
    );
    if (multiplier > 1) {
      this.addFloatingText(alien.x + 6.5, alien.y, `COMBO x${multiplier}`, '#fbbf24');
    }

    if (this.mode === 'timeAttack') {
      this.awardTime(1, alien.x + 6.5, alien.y + 4);
    }

    this.shockwaves.push({
      x: alien.x + 6.5,
      y: alien.y - 4,
      age: 0,
      duration: 0.35,
      maxRadius: 7,
      color: '#7c96f3',
    });

    if (this.effectSettings.hitStop) this.hitStopRemaining = HIT_STOP_SECONDS;
    if (this.effectSettings.shake) this.shakeRemaining = SHAKE_SECONDS;
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({ x, y, text, color, age: 0, duration: 0.85 });
  }

  private awardTime(amount: number, x: number, y: number): void {
    const bonus = consumeTimeBonus(this.timeBonusRemaining, amount);
    this.timeBonusRemaining = bonus.remaining;
    if (bonus.granted <= 0) return;

    this.timeLeft = addTimeWithCap(this.timeLeft, bonus.granted);
    this.addFloatingText(x, y, `+${bonus.granted} s`, '#b7f75a');
  }

  private updateVisualEffects(delta: number): void {
    for (const shockwave of this.shockwaves) shockwave.age += delta;
    this.shockwaves = this.shockwaves.filter((shockwave) => shockwave.age < shockwave.duration);

    for (const text of this.floatingTexts) text.age += delta;
    this.floatingTexts = this.floatingTexts.filter((text) => text.age < text.duration);
  }

  private updateDrift(delta: number): void {
    if (this.waveModifier !== 'drift' || this.aliens.length === 0) return;

    this.driftTimer += delta;
    while (this.driftTimer >= 0.4) {
      this.driftTimer -= 0.4;
      const minX = Math.min(...this.aliens.map((alien) => alien.x));
      const maxX = Math.max(...this.aliens.map((alien) => alien.x)) + 13;

      if (
        (this.driftDirection > 0 && maxX + 1 > GRID_COLS) ||
        (this.driftDirection < 0 && minX - 1 < 0)
      ) {
        this.driftDirection *= -1;
      }

      for (const alien of this.aliens) {
        alien.x += this.driftDirection;
      }
      this.blueJump = null;
    }
  }

  private updateBlueMovement(delta: number): void {
    const remaining = this.aliens.length;

    if (remaining === 0 || remaining > BLUE_MOVE_THRESHOLD) {
      this.blueJump = null;
      this.blueMoveTimer = 0;
      return;
    }

    if (this.powerups.effects.freeze > 0) return;

    if (this.blueJump) {
      this.blueJump.elapsed += delta;
      if (this.blueJump.elapsed >= this.blueJump.duration) {
        this.completeBlueJump();
      }
      return;
    }

    if (this.blueMoveTimer <= 0) {
      this.blueMoveTimer = blueMoveInterval(remaining, this.waveModifier);
    }
    this.blueMoveTimer = Math.max(0, this.blueMoveTimer - delta);
    if (this.blueMoveTimer > 0) return;

    const current = this.aliens.find((alien) => alien.active);
    if (!current) {
      this.blueMoveTimer = blueMoveInterval(remaining, this.waveModifier);
      return;
    }

    if (remaining === 1) {
      const destination = chooseLoneAlienDestination(current, this.motionMask);
      if (!destination) {
        this.blueMoveTimer = 0.25;
        return;
      }
      this.blueJump = {
        fromId: current.id,
        toId: current.id,
        targetX: destination.x,
        targetY: destination.y,
        elapsed: 0,
        duration: BLUE_MOVE_TELEGRAPH,
      };
      return;
    }

    const target = chooseBlueJumpTarget(this.aliens, current.id, this.motionMask);
    if (!target) {
      this.blueMoveTimer = 0.25;
      return;
    }

    this.blueJump = {
      fromId: current.id,
      toId: target.id,
      elapsed: 0,
      duration: BLUE_MOVE_TELEGRAPH,
    };
  }

  private completeBlueJump(): void {
    const jump = this.blueJump;
    if (!jump) return;

    const from = this.aliens.find((alien) => alien.id === jump.fromId);
    const to = this.aliens.find((alien) => alien.id === jump.toId);

    if (from && to && from.active) {
      if (jump.targetX !== undefined && jump.targetY !== undefined) {
        from.x = jump.targetX;
        from.y = jump.targetY;
      } else {
        for (const alien of this.aliens) {
          alien.active = alien.id === jump.toId;
        }
      }
      this.audio.playJump();
    }

    this.blueJump = null;
    this.blueMoveTimer = blueMoveInterval(this.aliens.length, this.waveModifier);
  }

  private applyPowerup(collected: CollectedPowerup): void {
    if (collected.type === 'pulse') {
      const radius = 24;
      const remaining: Alien[] = [];

      for (const alien of this.aliens) {
        const dx = alien.x + 6.5 - collected.x;
        const dy = alien.y - 4 - collected.y;
        const inRange = dx * dx + dy * dy <= radius * radius;

        if (!alien.active && inRange) {
          this.createFragments(alien);
        } else {
          remaining.push(alien);
        }
      }

      this.aliens = remaining;
      this.shockwaves.push({
        x: collected.x,
        y: collected.y,
        age: 0,
        duration: 0.45,
        maxRadius: 12,
        color: '#f472b6',
      });

      const jump = this.blueJump;
      if (jump && !this.aliens.some((alien) => alien.id === jump.toId)) {
        this.blueJump = null;
        this.blueMoveTimer = blueMoveInterval(this.aliens.length, this.waveModifier);
      }
    } else if (collected.type === 'time') {
      this.awardTime(3, collected.x, collected.y);
    } else {
      const label = collected.type === 'freeze' ? 'FREEZE' : 'DOUBLE POINTS';
      const color = collected.type === 'freeze' ? '#7dd3fc' : '#fbbf24';
      this.addFloatingText(collected.x, collected.y, label, color);
    }
  }

  private createFragments(alien: Alien): void {
    const color = alien.active ? '#7c96f3' : '#d8ffe9';

    for (let column = 0; column < INVADER_WIDTH; column++) {
      for (let row = 0; row < INVADER_HEIGHT; row++) {
        const bit = INVADER_HEIGHT - 1 - row;
        if ((INVADERS[alien.type][column] & (1 << bit)) === 0) continue;
        if (Math.random() > 0.45) continue;
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 12;
        const life = 0.35 + Math.random() * 0.55;
        this.particles.push({
          x: alien.x + column,
          y: alien.y - bit,
          velocityX: Math.cos(angle) * speed,
          velocityY: Math.sin(angle) * speed,
          life,
          maxLife: life,
          color,
        });
      }
    }
  }

  private updateParticles(delta: number): void {
    for (const particle of this.particles) {
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.life -= delta;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  private endGame(): void {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.emitUpdate();
    this.onGameOver({ mode: this.mode, score: this.score, round: this.round });
  }

  private snapshot(): GameSnapshot {
    return {
      mode: this.mode,
      phase: this.phase,
      score: this.score,
      round: this.round,
      timeLeft: this.timeLeft,
      countdown: this.countdown,
      motionLevel: this.motionLevel,
      waveArming: this.waveArming,
      blueJump: this.blueJump
        ? {
            fromId: this.blueJump.fromId,
            toId: this.blueJump.toId,
            progress: Math.min(1, this.blueJump.elapsed / this.blueJump.duration),
            targetX: this.blueJump.targetX,
            targetY: this.blueJump.targetY,
          }
        : null,
      hand: this.handTracker.current,
      powerup: this.powerups.snapshot,
      powerupEffects: this.powerups.effects,
      combo: comboSnapshot(this.combo),
      waveModifier: this.waveModifier,
      shockwaves: this.shockwaves,
      floatingTexts: this.floatingTexts,
      banner: this.banner,
      shake:
        this.effectSettings.shake && this.shakeRemaining > 0
          ? { x: (Math.random() - 0.5) * 5, y: (Math.random() - 0.5) * 5 }
          : { x: 0, y: 0 },
      timeBonusRemaining: this.timeBonusRemaining,
    };
  }

  private emitUpdate(): void {
    this.onUpdate(this.snapshot());
  }
}
