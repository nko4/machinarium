export type GameMode = 'classic' | 'timeAttack';

export interface ScoreEntry {
  id: number;
  name: string;
  score: number;
  mode: GameMode;
  createdAt: string;
}

export type ClientMessage =
  | {
      type: 'score:submit';
      name: string;
      score: number;
      mode: GameMode;
    };

export type ServerMessage =
  | { type: 'scores'; scores: ScoreEntry[] }
  | { type: 'error'; message: string };

export const CLASSIC_ROUNDS = 10;
export const TIME_ATTACK_SECONDS = 90;
export const TIME_ATTACK_BONUS_BUDGET = 15;
export const MAX_LEADERBOARD_ENTRIES = 10;
