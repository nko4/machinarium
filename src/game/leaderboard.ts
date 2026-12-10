import type { GameMode, ScoreEntry, ServerMessage } from '../shared/protocol';

export type ConnectionState = 'connecting' | 'online' | 'offline';

interface PendingScore {
  name: string;
  score: number;
  mode: GameMode;
}

export class LeaderboardClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: number | undefined;
  private pendingScore: PendingScore | null = null;
  private disposed = false;

  constructor(
    private readonly onScores: (scores: ScoreEntry[]) => void,
    private readonly onConnectionChange: (state: ConnectionState) => void,
  ) {}

  connect(): void {
    this.disposed = false;
    this.openSocket();
  }

  submit(name: string, score: number, mode: GameMode): void {
    if (score <= 0) return;
    this.pendingScore = { name, score, mode };
    this.flushPendingScore();
  }

  disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer !== undefined) window.clearTimeout(this.reconnectTimer);
    this.socket?.close();
    this.socket = null;
  }

  private openSocket(): void {
    if (this.disposed) return;
    this.onConnectionChange('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
    this.socket = socket;

    socket.addEventListener('open', () => {
      this.onConnectionChange('online');
      this.flushPendingScore();
    });

    socket.addEventListener('message', (event) => {
      try {
        const message = JSON.parse(String(event.data)) as ServerMessage;
        if (message.type === 'scores' && Array.isArray(message.scores)) {
          this.onScores(message.scores);
        }
      } catch {
        // Ignore malformed messages without breaking the connection.
      }
    });

    socket.addEventListener('close', () => {
      if (this.disposed) return;
      this.onConnectionChange('offline');
      this.reconnectTimer = window.setTimeout(() => this.openSocket(), 3000);
    });

    socket.addEventListener('error', () => {
      socket.close();
    });
  }

  private flushPendingScore(): void {
    if (!this.pendingScore || this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type: 'score:submit', ...this.pendingScore }));
    this.pendingScore = null;
  }
}
