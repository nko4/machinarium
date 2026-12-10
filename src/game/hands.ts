import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { handToPoints, smoothPoint } from './hand-geometry';
import type { HandPoint, HandState } from './types';

const MODEL_URL = '/assets/models/hand_landmarker.task';
const WASM_URL = '/assets/models/wasm';
const DETECTION_INTERVAL_MS = 1000 / 30;

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private initialization: Promise<void> | null = null;
  private lastDetectionAt = 0;
  private smoothedHands: HandPoint[][] = [];
  private state: HandState = {
    available: false,
    active: false,
    cursor: null,
    points: [],
  };

  get current(): HandState {
    return this.state;
  }

  async initialize(): Promise<void> {
    if (this.initialization) return this.initialization;

    this.initialization = (async () => {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
        const options = {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU' as const,
          },
          runningMode: 'VIDEO' as const,
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6,
        };

        try {
          this.landmarker = await HandLandmarker.createFromOptions(fileset, options);
        } catch {
          this.landmarker = await HandLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          });
        }
        this.state = { ...this.state, available: true };
      } catch {
        this.landmarker = null;
        this.state = { available: false, active: false, cursor: null, points: [] };
      }
    })();

    return this.initialization;
  }

  detect(video: HTMLVideoElement, now = performance.now()): HandState {
    if (!this.landmarker || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return this.state;
    }
    if (now - this.lastDetectionAt < DETECTION_INTERVAL_MS) return this.state;
    this.lastDetectionAt = now;

    try {
      const result = this.landmarker.detectForVideo(video, now);
      const landmarks = result.landmarks ?? [];

      if (landmarks.length === 0) {
        this.smoothedHands = [];
        this.state = { available: true, active: false, cursor: null, points: [] };
        return this.state;
      }

      const smoothedHands = landmarks.slice(0, 2).map((hand, handIndex) => {
        const points = handToPoints(hand);
        const previous = this.smoothedHands[handIndex] ?? [];
        return points.map((point, pointIndex) =>
          previous[pointIndex] ? smoothPoint(previous[pointIndex], point) : point,
        );
      });

      this.smoothedHands = smoothedHands;
      this.state = {
        available: true,
        active: true,
        cursor: smoothedHands[0]?.[0] ?? null,
        points: smoothedHands.flat(),
      };
    } catch {
      this.smoothedHands = [];
      this.state = { ...this.state, active: false, cursor: null, points: [] };
    }

    return this.state;
  }

  reset(): void {
    this.smoothedHands = [];
    this.state = {
      available: this.state.available,
      active: false,
      cursor: null,
      points: [],
    };
  }

  close(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.initialization = null;
    this.smoothedHands = [];
    this.state = { available: false, active: false, cursor: null, points: [] };
  }
}
