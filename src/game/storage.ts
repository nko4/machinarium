import type { EffectSettings } from './types';

const STORAGE_KEY = 'webcam-space-invaders:profile:v1';

export interface PlayerProfile extends EffectSettings {
  name: string;
  best: number;
  sound: boolean;
}

const reducedMotion =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DEFAULT_PROFILE: PlayerProfile = {
  name: '',
  best: 0,
  sound: true,
  shake: !reducedMotion,
  hitStop: !reducedMotion,
  controlMode: 'hands',
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PROFILE };

    const candidate = parsed as Partial<PlayerProfile>;
    return {
      name: typeof candidate.name === 'string' ? candidate.name.slice(0, 16) : '',
      best:
        typeof candidate.best === 'number' && Number.isFinite(candidate.best)
          ? Math.max(0, Math.floor(candidate.best))
          : 0,
      sound: typeof candidate.sound === 'boolean' ? candidate.sound : true,
      shake: typeof candidate.shake === 'boolean' ? candidate.shake : !reducedMotion,
      hitStop: typeof candidate.hitStop === 'boolean' ? candidate.hitStop : !reducedMotion,
      controlMode:
        candidate.controlMode === 'hands' || candidate.controlMode === 'silhouette'
          ? candidate.controlMode
          : 'hands',
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Private browsing or full storage should never block a game.
  }
}
