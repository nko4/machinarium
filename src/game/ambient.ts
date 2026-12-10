interface AmbientParticle {
  x: number;
  y: number;
  size: number;
  speed: number;
  alpha: number;
  phase: number;
  twinkleSpeed: number;
  color: string;
}

const COLORS = ['#d7e5dc', '#a8c7ba', '#b7f75a'] as const;

export function ambientParticleCount(width: number, height: number): number {
  return Math.min(560, Math.max(220, Math.floor((width * height) / 3250)));
}

/**
 * A quiet pixel starfield rendered behind the game.
 * It is intentionally independent from the motion detector.
 */
export class AmbientBackground {
  private readonly context: CanvasRenderingContext2D;
  private readonly motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  private particles: AmbientParticle[] = [];
  private width = 0;
  private height = 0;
  private animationFrame = 0;
  private lastFrameTime = 0;
  private intensity = 0;
  private targetIntensity = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize the ambient background.');
    this.context = context;
    this.resize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.motionQuery.addEventListener('change', this.handleMotionPreferenceChange);
  }

  start(): void {
    this.draw();
    if (this.motionQuery.matches || this.animationFrame) return;
    this.lastFrameTime = performance.now();
    this.animationFrame = requestAnimationFrame(this.frame);
  }

  setIntensity(value: number): void {
    this.targetIntensity = Math.min(1, Math.max(0, value));
  }

  stop(): void {
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
  }

  destroy(): void {
    this.stop();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.motionQuery.removeEventListener('change', this.handleMotionPreferenceChange);
  }

  private frame = (now: number): void => {
    const delta = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;
    this.intensity += (this.targetIntensity - this.intensity) * Math.min(1, delta * 3);
    const speedMultiplier = 1 + this.intensity * 0.6;

    for (const particle of this.particles) {
      particle.x -= particle.speed * speedMultiplier * delta;
      particle.y += particle.speed * speedMultiplier * 0.18 * delta;
      if (particle.x < -4) particle.x = this.width + 4;
      if (particle.y > this.height + 4) particle.y = -4;
    }

    this.draw(now);
    this.animationFrame = requestAnimationFrame(this.frame);
  };

  private draw(now = 0): void {
    this.context.clearRect(0, 0, this.width, this.height);

    for (const particle of this.particles) {
      const twinkle = this.motionQuery.matches
        ? 1
        : 0.72 + 0.28 * Math.sin(now * 0.001 * particle.twinkleSpeed + particle.phase);
      this.context.globalAlpha = particle.alpha * twinkle * (1 + this.intensity * 0.35);
      this.context.fillStyle = particle.color;
      this.context.fillRect(
        Math.round(particle.x),
        Math.round(particle.y),
        particle.size,
        particle.size,
      );
    }

    this.context.globalAlpha = 1;
  }

  private handleResize = (): void => {
    this.resize();
    this.draw();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.stop();
    } else {
      this.start();
    }
  };

  private handleMotionPreferenceChange = (): void => {
    this.stop();
    this.start();
  };

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.particles = this.createParticles();
  }

  private createParticles(): AmbientParticle[] {
    const count = ambientParticleCount(this.width, this.height);
    return Array.from({ length: count }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: depth > 0.9 ? 6 : depth > 0.6 ? 4 : 2,
        speed: 2 + depth * 8,
        alpha: 0.08 + depth * 0.18,
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.5 + Math.random() * 1.2,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      };
    });
  }
}
