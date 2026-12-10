import { FONT, FONT_HEIGHT, FONT_WIDTH } from './font';
import { INVADER_HEIGHT, INVADER_WIDTH, INVADERS } from './invaders';
import type { Alien, GameSnapshot, Particle, PowerupSnapshot } from './types';
import { CELL_SIZE, GRID_COLS, GRID_ROWS, HEAD_SAFE_ROW } from './types';

const COLORS = {
  motion: '#7126a8',
  alien: '#d8ffe9',
  activeAlien: '#7c96f3',
  text: '#f4f1de',
  countdown: '#ffffff',
  safeLine: '#b7f75a',
} as const;

export class Renderer {
  private readonly context: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('Could not initialize the game canvas.');
    this.context = context;
    this.context.imageSmoothingEnabled = false;
  }

  render(
    snapshot: GameSnapshot,
    motionMask: Uint8Array,
    aliens: readonly Alien[],
    particles: readonly Particle[],
  ): void {
    const { width, height } = this.canvas;
    this.context.clearRect(0, 0, width, height);

    this.context.save();
    this.context.translate(snapshot.shake.x, snapshot.shake.y);
    this.drawMotion(motionMask);
    this.drawHandCursor(snapshot.hand);
    this.drawPowerup(snapshot.powerup);
    this.drawAliens(aliens, snapshot.waveArming > 0, snapshot.blueJump);
    this.drawBlueJump(aliens, snapshot.blueJump);
    this.drawParticles(particles);
    this.drawShockwaves(snapshot.shockwaves);
    this.drawFloatingTexts(snapshot.floatingTexts);
    this.drawHeadGuide(snapshot);
    this.drawHud(snapshot);
    this.context.restore();

    if (snapshot.banner) {
      this.drawBanner(snapshot.banner);
    }

    if (snapshot.phase === 'countdown') {
      this.drawCenteredMessage(
        String(Math.max(1, Math.ceil(snapshot.countdown))),
        'KEEP YOUR HEAD BELOW THE LINE - REACH WITH YOUR HANDS',
      );
    } else if (snapshot.phase === 'intermission') {
      this.drawCenteredMessage(`ROUND ${snapshot.round}`, 'GET READY');
    }
  }

  private drawMotion(mask: Uint8Array): void {
    this.context.fillStyle = COLORS.motion;
    const size = CELL_SIZE - 2;

    for (let cell = 0; cell < mask.length; cell++) {
      if (mask[cell] === 0) continue;
      const x = (cell % GRID_COLS) * CELL_SIZE + 1;
      const y = Math.floor(cell / GRID_COLS) * CELL_SIZE + 1;
      this.context.fillRect(x, y, size, size);
    }
  }

  private drawHandCursor(hand: GameSnapshot['hand']): void {
    if (!hand.active || !hand.cursor) return;

    const x = Math.round(hand.cursor.x * CELL_SIZE);
    const y = Math.round(hand.cursor.y * CELL_SIZE);
    this.context.save();
    this.context.fillStyle = COLORS.safeLine;
    this.context.globalAlpha = 0.75;
    this.context.fillRect(x - 10, y - 1, 7, 2);
    this.context.fillRect(x + 4, y - 1, 7, 2);
    this.context.fillRect(x - 1, y - 10, 2, 7);
    this.context.fillRect(x - 1, y + 4, 2, 7);
    this.context.fillRect(x - 2, y - 2, 4, 4);
    this.context.restore();
  }

  private drawPowerup(powerup: PowerupSnapshot | null): void {
    if (!powerup) return;

    const colors = {
      freeze: '#7dd3fc',
      double: '#fbbf24',
      pulse: '#f472b6',
      time: '#b7f75a',
    } as const;
    const labels = {
      freeze: 'F',
      double: 'x2',
      pulse: 'P',
      time: '+3',
    } as const;

    const x = powerup.x * CELL_SIZE;
    const y = powerup.y * CELL_SIZE;
    const size = 8 * CELL_SIZE;
    const centerX = x + size / 2;
    const centerY = y + size / 2;
    const age = 8 - powerup.remaining;

    this.context.save();
    this.context.globalAlpha = Math.min(1, age * 4);
    this.context.fillStyle = colors[powerup.type];
    this.context.fillRect(x, y, size, size);
    this.context.fillStyle = '#05060a';
    this.context.fillRect(x + 5, y + 5, size - 10, size - 10);
    this.context.fillStyle = colors[powerup.type];
    this.context.font = '16px "Atari", monospace';
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    this.context.fillText(labels[powerup.type], centerX, centerY + 1);

    if (powerup.collectionProgress > 0) {
      this.context.strokeStyle = '#ffffff';
      this.context.lineWidth = 3;
      this.context.beginPath();
      this.context.arc(
        centerX,
        centerY,
        size * 0.72,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * powerup.collectionProgress,
      );
      this.context.stroke();
    }

    this.context.restore();
  }

  private drawAliens(
    aliens: readonly Alien[],
    arming: boolean,
    blueJump: GameSnapshot['blueJump'],
  ): void {
    const baseAlpha = arming ? 0.55 : 1;

    for (const alien of aliens) {
      const isJumpTarget =
        blueJump !== null && blueJump.toId === alien.id && blueJump.fromId !== blueJump.toId;
      const pulse =
        isJumpTarget && blueJump
          ? 0.3 + 0.7 * Math.abs(Math.sin(blueJump.progress * Math.PI * 3))
          : baseAlpha;

      this.context.globalAlpha = pulse;
      this.drawAlienSprite(
        alien,
        alien.x,
        alien.y,
        alien.active || isJumpTarget ? COLORS.activeAlien : COLORS.alien,
      );
    }

    this.context.globalAlpha = 1;
  }

  private drawBlueJump(
    aliens: readonly Alien[],
    blueJump: GameSnapshot['blueJump'],
  ): void {
    if (!blueJump) return;

    const from = aliens.find((alien) => alien.id === blueJump.fromId);
    const to = aliens.find((alien) => alien.id === blueJump.toId);
    if (!from) return;

    const targetX = blueJump.targetX ?? to?.x;
    const targetY = blueJump.targetY ?? to?.y;
    if (targetX === undefined || targetY === undefined) return;

    const pulse = 0.3 + 0.7 * Math.abs(Math.sin(blueJump.progress * Math.PI * 3));

    if (blueJump.targetX !== undefined && blueJump.targetY !== undefined) {
      this.context.globalAlpha = pulse;
      this.drawAlienSprite(from, targetX, targetY, COLORS.activeAlien);
      this.context.globalAlpha = 1;
    }

    const sparkX = Math.round(from.x + (targetX - from.x) * blueJump.progress);
    const sparkY = Math.round(from.y - 4 + (targetY - from.y) * blueJump.progress);
    this.context.fillStyle = COLORS.activeAlien;
    this.drawCell(sparkX, sparkY);
  }

  private drawAlienSprite(alien: Alien, x: number, y: number, color: string): void {
    const sprite = INVADERS[alien.type];
    this.context.fillStyle = color;

    for (let column = 0; column < INVADER_WIDTH; column++) {
      for (let row = 0; row < INVADER_HEIGHT; row++) {
        const bit = INVADER_HEIGHT - 1 - row;
        if ((sprite[column] & (1 << bit)) === 0) continue;
        this.drawCell(x + column, y - bit);
      }
    }
  }

  private drawParticles(particles: readonly Particle[]): void {
    for (const particle of particles) {
      this.context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      this.context.fillStyle = particle.color;
      this.drawCell(Math.round(particle.x), Math.round(particle.y));
    }
    this.context.globalAlpha = 1;
  }

  private drawShockwaves(shockwaves: readonly GameSnapshot['shockwaves'][number][]): void {
    this.context.save();

    for (const shockwave of shockwaves) {
      const progress = Math.min(1, shockwave.age / shockwave.duration);
      const radius = shockwave.maxRadius * progress;
      this.context.globalAlpha = 1 - progress;
      this.context.strokeStyle = shockwave.color;
      this.context.lineWidth = 2;
      this.context.strokeRect(
        (shockwave.x - radius) * CELL_SIZE,
        (shockwave.y - radius) * CELL_SIZE,
        radius * 2 * CELL_SIZE,
        radius * 2 * CELL_SIZE,
      );
    }

    this.context.restore();
  }

  private drawFloatingTexts(texts: readonly GameSnapshot['floatingTexts'][number][]): void {
    this.context.save();
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    this.context.font = '14px "Atari", monospace';

    for (const text of texts) {
      const progress = Math.min(1, text.age / text.duration);
      this.context.globalAlpha = 1 - progress;
      this.context.fillStyle = text.color;
      this.context.fillText(
        text.text,
        text.x * CELL_SIZE,
        (text.y - text.age * 6) * CELL_SIZE,
      );
    }

    this.context.restore();
  }

  private drawBanner(banner: GameSnapshot['banner']): void {
    if (!banner) return;

    const { width } = this.canvas;
    this.context.save();
    this.context.globalAlpha = Math.min(1, banner.remaining * 2);
    this.context.fillStyle = 'rgba(5, 6, 10, 0.78)';
    this.context.fillRect(width / 2 - 190, 30, 380, 46);
    this.context.fillStyle = COLORS.safeLine;
    this.context.font = '18px "8-Bit Wonder", monospace';
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    this.context.fillText(banner.text, width / 2, 54);
    this.context.restore();
  }

  private drawHud(snapshot: GameSnapshot): void {
    const time = Math.max(0, Math.ceil(snapshot.timeLeft));
    const minutes = Math.floor(time / 60);
    const seconds = String(time % 60).padStart(2, '0');
    const text =
      snapshot.mode === 'classic'
        ? `SCORE:${snapshot.score} ROUND:${Math.min(snapshot.round, 10)}/10`
        : `SCORE:${snapshot.score} TIME:${minutes}:${seconds}`;

    this.drawBitmapText(text.toUpperCase(), 1, GRID_ROWS - FONT_HEIGHT - 1, COLORS.text);
  }

  private drawHeadGuide(snapshot: GameSnapshot): void {
    if (snapshot.phase === 'idle' || snapshot.phase === 'gameover') {
      return;
    }

    const showLabel =
      snapshot.phase === 'countdown' ||
      snapshot.phase === 'intermission' ||
      snapshot.waveArming > 0;
    const y = HEAD_SAFE_ROW * CELL_SIZE;
    const label =
      snapshot.waveArming > 0 ? 'REACH WITH YOUR HANDS' : 'KEEP YOUR HEAD BELOW THE LINE';

    this.context.save();
    this.context.fillStyle = 'rgba(183, 247, 90, 0.035)';
    this.context.fillRect(0, y, this.canvas.width, this.canvas.height - y);
    this.context.strokeStyle = COLORS.safeLine;
    this.context.globalAlpha = showLabel ? 0.75 : 0.25;
    this.context.lineWidth = 2;
    this.context.setLineDash([10, 8]);
    this.context.beginPath();
    this.context.moveTo(0, y);
    this.context.lineTo(this.canvas.width, y);
    this.context.stroke();
    this.context.setLineDash([]);

    if (showLabel) {
      this.context.fillStyle = COLORS.safeLine;
      this.context.font = '12px "Atari", monospace';
      this.context.textAlign = 'left';
      this.context.textBaseline = 'bottom';
      this.context.fillText(label, 10, y - 7);
    }

    this.context.restore();
  }

  private drawBitmapText(text: string, column: number, row: number, color: string): void {
    this.context.fillStyle = color;

    for (let index = 0; index < text.length; index++) {
      const glyph = FONT[text.charCodeAt(index)] ?? FONT[63];
      const offsetX = column + index * FONT_WIDTH;

      for (let glyphColumn = 0; glyphColumn < FONT_WIDTH; glyphColumn++) {
        for (let glyphRow = 0; glyphRow < FONT_HEIGHT; glyphRow++) {
          if ((glyph[glyphColumn] & (1 << glyphRow)) === 0) continue;
          this.drawCell(offsetX + glyphColumn, row + glyphRow);
        }
      }
    }
  }

  private drawCell(column: number, row: number): void {
    if (column < 0 || column >= GRID_COLS || row < 0 || row >= GRID_ROWS) return;
    this.context.fillRect(
      column * CELL_SIZE + 1,
      row * CELL_SIZE + 1,
      CELL_SIZE - 2,
      CELL_SIZE - 2,
    );
  }

  private drawCenteredMessage(message: string, subtitle?: string): void {
    const { width, height } = this.canvas;
    this.context.save();
    this.context.fillStyle = 'rgba(5, 6, 10, 0.76)';
    this.context.fillRect(0, height / 2 - 90, width, 180);
    this.context.fillStyle = COLORS.countdown;
    this.context.textAlign = 'center';
    this.context.textBaseline = 'middle';
    this.context.font = '48px "8-Bit Wonder", monospace';
    this.context.fillText(message, width / 2, height / 2 - 18);

    if (subtitle) {
      this.context.fillStyle = COLORS.safeLine;
      this.context.font = '14px "Atari", monospace';
      this.context.fillText(subtitle, width / 2, height / 2 + 48);
    }

    this.context.restore();
  }
}
