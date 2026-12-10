import { DatabaseSync } from 'node:sqlite';
import type { GameMode, ScoreEntry } from '../shared/protocol.js';
import { MAX_LEADERBOARD_ENTRIES } from '../shared/protocol.js';

interface ScoreRow {
  id: number;
  name: string;
  score: number;
  mode: GameMode;
  createdAt: string;
}

export function sanitizeName(value: unknown): string {
  if (typeof value !== 'string') return 'Anonymous';
  const clean = value
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 16);
  return clean || 'Anonymous';
}

export function isValidMode(value: unknown): value is GameMode {
  return value === 'classic' || value === 'timeAttack';
}

export class ScoreStore {
  private readonly database: import('node:sqlite').DatabaseSync;

  constructor(databasePath: string) {
    this.database = new DatabaseSync(databasePath);
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        score INTEGER NOT NULL CHECK (score >= 0),
        mode TEXT NOT NULL CHECK (mode IN ('classic', 'timeAttack')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS scores_ranking ON scores(score DESC, created_at ASC);
    `);
  }

  list(): ScoreEntry[] {
    const rows = this.database
      .prepare(
        `SELECT id, name, score, mode, created_at AS createdAt
         FROM scores
         ORDER BY score DESC, created_at ASC, id ASC
         LIMIT ?`,
      )
      .all(MAX_LEADERBOARD_ENTRIES) as unknown as ScoreRow[];
    return rows.map((row) => ({ ...row }));
  }

  add(name: string, score: number, mode: GameMode): ScoreEntry[] {
    this.database
      .prepare('INSERT INTO scores (name, score, mode) VALUES (?, ?, ?)')
      .run(sanitizeName(name), Math.floor(score), mode);
    return this.list();
  }

  close(): void {
    this.database.close();
  }
}
