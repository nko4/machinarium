# Palm Blasters

A 2013 arcade game rebuilt with modern web standards: your silhouette, captured by the webcam, becomes a pixel grid you use to destroy the blue alien. There is no controller, keyboard, or installation: **your body is the controller**.

## Quick start

Requirements: **Node.js 22.12 or newer** (the server uses Node's built-in SQLite) and a browser with `getUserMedia` support.

```sh
npm install
npm run dev
```

- Client: <http://localhost:5173>
- API and WebSocket: <http://localhost:3000>

Camera access requires a secure context: `localhost` works in development. In production, serve the app over HTTPS.

### Production

```sh
npm run build
npm start
```

The server listens on port `3000` by default. Set `PORT` to change it:

```sh
PORT=8080 npm start
```

The leaderboard is stored in `data/scores.db`. Webcam video **never leaves the browser**: only frame differences are processed to build the motion grid.

Hand tracking also runs locally. The MediaPipe model and WASM runtime are served from `public/assets/models/`. `@mediapipe/tasks-vision` is intentionally pinned to 0.10.21 because later versions include usage telemetry without an opt-out API; the pinned version does not contain that telemetry endpoint.

## Deploying to Railway

The repository includes a Dockerfile and a GitHub Actions workflow. Railway can build and deploy it directly from GitHub.

1. Push the repository to GitHub and create a Railway project from it.
2. In the service settings, add a **volume** and mount it at `/data`.
3. Add the environment variable `SCORES_DB=/data/scores.db`.
4. Set the healthcheck path to `/api/health`.
5. Keep the service at **one replica**. The in-memory WebSocket broadcast and SQLite file are designed for a single instance.
6. Generate a Railway domain or attach a custom domain. Railway provides HTTPS via Let's Encrypt, which is required for camera access.

Railway injects `PORT` automatically, and the server listens on it. WebSocket connections use the same origin, so no additional proxy configuration is needed.

The Dockerfile builds the Vite client and Node server before starting `npm start`. The local `data/` directory is only for development; production data lives on the mounted volume.

### Continuous integration

`.github/workflows/ci.yml` runs type checking, tests, the production build, and `npm audit` on pull requests and pushes to `master`.

## How to play

1. Enter your name and choose a mode.
2. Allow camera access.
3. Place your head below the green line.
4. Move your hands in front of the camera; your movement appears in purple.
5. Reach out and touch the blue alien to score. When it is destroyed, another alien becomes the target.
6. When five or fewer aliens remain, the blue alien starts jumping between survivors. If only one remains, it moves around the formation.
7. Collect lateral power-ups by holding a tracked hand over them for 250 ms. They never react to motion or lighting changes.
8. Clear the waves or score as many points as possible in 90 seconds.

### Power-ups, combos, and waves

- **Freeze** stops blue-alien jumps for 4 seconds.
- **Double** doubles points for 5 seconds.
- **Pulse** clears nearby white aliens, never the blue one.
- **Time +3** adds 3 seconds in time-attack mode.
- Consecutive blue hits within 4 seconds build a `x1–x4` combo. White aliens do not break it.
- From wave 3, waves cycle through **Drift**, **Restless Blue**, **Scattered**, and **Bonus** modifiers.
- Screen shake and hit-stop can be disabled independently in the Effects panel.

Power-ups require local hand tracking. If the model is unavailable or tracking is lost, power-ups are disabled and the base game keeps working.

### Control modes

The Effects panel lets you compare two ways of hitting aliens:

- **Hand tracking:** only tracked palm and fingertip positions can destroy aliens. Elbows, lighting changes, and the rest of your silhouette cannot score.
- **Classic silhouette:** the original motion-grid collision, useful as a fallback or to compare the feel.

The purple silhouette remains visible in both modes. If hand tracking is not ready yet, hand mode temporarily falls back to silhouette and shows a status message.

Modes:

- **Classic:** ten rounds, as in the original project.
- **Time attack:** ninety seconds to get the highest score. Time rewards draw from a shared 15-second bonus budget per run, so the mode cannot continue forever.

Your personal best is stored in `localStorage`. Completed scores are sent over WebSocket and the leaderboard updates live for every connected player. If the server is unavailable, the local game still works.

## Music

The soundtrack rotates between chiptune and electronic tracks by **Kevin MacLeod**, released under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Full credits are in [MUSIC.md](MUSIC.md).

Browsers do not allow audio autoplay before the first user interaction. The page therefore shows **Up next** on load and **Now playing** as soon as the music starts.

Looking for more music? Good places to explore are [OpenGameArt](https://opengameart.org/), [Incompetech](https://incompetech.com/music/royalty-free/music.html), and [Free Music Archive](https://freemusicarchive.org/). Always check the license of each individual track; "free to download" does not necessarily mean it can be redistributed or used in an open-source project.

## Development

```sh
npm run dev          # Vite + WebSocket server
npm run typecheck    # TypeScript checks
npm test             # Unit tests with Vitest
npm run build        # Build client and server
```

### Structure

```text
index.html                 UI and scoreboard
src/
  main.ts                  UI, camera, game and leaderboard coordination
  style.css                Responsive design
  game/
    game.ts                State, rounds, collisions and scoring
    motion.ts              Frame differencing and motion grid
    illumination.ts        Global/local lighting-change rejection
    hands.ts               Local MediaPipe hand tracking
    hand-geometry.ts       Landmark mapping and smoothing
    powerups.ts            Lateral power-up spawning and collection
    combo.ts               Combo state and multipliers
    renderer.ts            Canvas 2D rendering and bitmap font
    camera.ts              getUserMedia lifecycle
    audio.ts               Music playlist and Web Audio effects
    leaderboard.ts         WebSocket client
    storage.ts             localStorage profile and personal best
  server/
    index.ts               Fastify, static files and WebSocket
    scores.ts              Validation and SQLite persistence
  shared/protocol.ts       Shared message and data types
tests/                     Unit tests
public/assets/             Audio, fonts, and local MediaPipe model
```

The legacy version (Node KO 2013, Express 3, Jade, Stylus, CoffeeScript and jQuery) is preserved in Git history at commit `8a7633c`.
