import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, ServerMessage } from '../shared/protocol.js';
import { isValidMode, sanitizeName, ScoreStore } from './scores.js';

const port = Number(process.env.PORT ?? 3000);
const databasePath = process.env.SCORES_DB
  ? resolve(process.env.SCORES_DB)
  : fileURLToPath(new URL('../../data/scores.db', import.meta.url));
const staticPath = fileURLToPath(new URL('../../dist', import.meta.url));

mkdirSync(dirname(databasePath), { recursive: true });
const scores = new ScoreStore(databasePath);
const app = Fastify({ logger: true });

if (existsSync(staticPath)) {
  await app.register(fastifyStatic, { root: staticPath });
}

app.get('/api/health', async () => ({ status: 'ok' }));

app.get('/api/scores', async () => ({ scores: scores.list() }));

if (!existsSync(staticPath)) {
  app.get('/', async () => ({
    name: 'Palm Blasters',
    message: 'Development server. Open the Vite client at http://localhost:5173',
  }));
}

const webSocketServer = new WebSocketServer({
  server: app.server,
  path: '/ws',
  maxPayload: 4096,
});

webSocketServer.on('connection', (socket) => {
  let lastSubmission = 0;
  send(socket, { type: 'scores', scores: scores.list() });

  socket.on('message', (data, isBinary) => {
    const payload = Array.isArray(data)
      ? Buffer.concat(data)
      : Buffer.isBuffer(data)
        ? data
        : Buffer.from(data);
    if (isBinary || payload.length > 4096) return;

    try {
      const message = JSON.parse(payload.toString()) as Partial<ClientMessage>;
      if (message.type !== 'score:submit' || !isValidMode(message.mode)) return;
      if (typeof message.score !== 'number' || !Number.isFinite(message.score)) return;

      const now = Date.now();
      if (now - lastSubmission < 1000) return;
      lastSubmission = now;

      const score = Math.floor(message.score);
      if (score < 0 || score > 1_000_000) return;

      const updatedScores = scores.add(sanitizeName(message.name), score, message.mode);
      for (const client of webSocketServer.clients) {
        send(client, { type: 'scores', scores: updatedScores });
      }
    } catch {
      send(socket, { type: 'error', message: 'Invalid message.' });
    }
  });
});

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

async function shutdown(): Promise<void> {
  webSocketServer.close();
  await app.close();
  scores.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

await app.listen({ port, host: '0.0.0.0' });
