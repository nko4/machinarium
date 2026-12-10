import { DEFAULT_ILLUMINATION_OPTIONS, isBroadIlluminationChange } from './illumination';
import { CELL_COUNT, GRID_COLS, GRID_ROWS } from './types';

export interface MotionResult {
  mask: Uint8Array;
  activeCells: number[];
  level: number;
}

interface MotionOptions {
  pixelThreshold: number;
  cellThreshold: number;
}

const DEFAULT_OPTIONS: MotionOptions = {
  pixelThreshold: 30,
  cellThreshold: 0.12,
};

/**
 * Convierte la diferencia entre dos frames en una rejilla de movimiento.
 * It does not retain or transmit images: it only returns active cells.
 */
export class MotionDetector {
  private readonly context: CanvasRenderingContext2D;
  private previousFrame: Uint8Array | null = null;
  private currentFrame: Uint8Array | null = null;
  private hasPreviousFrame = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: MotionOptions = DEFAULT_OPTIONS,
  ) {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not initialize the capture canvas.');
    this.context = context;
  }

  reset(): void {
    this.previousFrame = null;
    this.hasPreviousFrame = false;
  }

  detect(video: HTMLVideoElement): MotionResult | null {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;

    const { width, height } = this.canvas;
    this.context.save();
    this.context.translate(width, 0);
    this.context.scale(-1, 1);
    this.context.drawImage(video, 0, 0, width, height);
    this.context.restore();

    const pixels = this.context.getImageData(0, 0, width, height).data;
    const frameSize = width * height;
    this.currentFrame ??= new Uint8Array(frameSize);
    this.previousFrame ??= new Uint8Array(frameSize);

    for (let index = 0; index < frameSize; index++) {
      const offset = index * 4;
      this.currentFrame[index] =
        (pixels[offset] * 77 + pixels[offset + 1] * 150 + pixels[offset + 2] * 29) >> 8;
    }

    if (!this.hasPreviousFrame) {
      this.previousFrame.set(this.currentFrame);
      this.hasPreviousFrame = true;
      return { mask: new Uint8Array(CELL_COUNT), activeCells: [], level: 0 };
    }

    if (
      isBroadIlluminationChange(
        this.currentFrame,
        this.previousFrame,
        {
          ...DEFAULT_ILLUMINATION_OPTIONS,
          pixelThreshold: this.options.pixelThreshold,
        },
        width,
        height,
      )
    ) {
      // The exposure change is not player movement. Adopt the new light level
      // as the reference so the flash is not carried into the next frame.
      this.previousFrame.set(this.currentFrame);
      return { mask: new Uint8Array(CELL_COUNT), activeCells: [], level: 0 };
    }

    const mask = new Uint8Array(CELL_COUNT);
    const activeCells: number[] = [];

    for (let row = 0; row < GRID_ROWS; row++) {
      const startY = Math.floor((row * height) / GRID_ROWS);
      const endY = Math.max(startY + 1, Math.floor(((row + 1) * height) / GRID_ROWS));

      for (let column = 0; column < GRID_COLS; column++) {
        const startX = Math.floor((column * width) / GRID_COLS);
        const endX = Math.max(startX + 1, Math.floor(((column + 1) * width) / GRID_COLS));
        let changedPixels = 0;
        let totalPixels = 0;

        for (let y = startY; y < endY; y++) {
          for (let x = startX; x < endX; x++) {
            const index = y * width + x;
            const difference = Math.abs(this.currentFrame[index] - this.previousFrame[index]);
            if (difference > this.options.pixelThreshold) changedPixels++;
            totalPixels++;
          }
        }

        if (changedPixels / totalPixels >= this.options.cellThreshold) {
          const cell = row * GRID_COLS + column;
          mask[cell] = 1;
          activeCells.push(cell);
        }
      }
    }

    this.previousFrame.set(this.currentFrame);
    return {
      mask,
      activeCells,
      level: activeCells.length / CELL_COUNT,
    };
  }
}
