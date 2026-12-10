import type { GameMode, ScoreEntry } from './shared/protocol';
import './style.css';
import { AudioManager } from './game/audio';
import type { MusicTrack } from './game/audio';
import { AmbientBackground } from './game/ambient';
import { Camera } from './game/camera';
import { Game } from './game/game';
import { HandTracker } from './game/hands';
import { LeaderboardClient } from './game/leaderboard';
import type { ConnectionState } from './game/leaderboard';
import { loadProfile, saveProfile } from './game/storage';
import type { GameResult, GameSnapshot } from './game/types';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

const canvas = byId<HTMLCanvasElement>('game-canvas');
const video = byId<HTMLVideoElement>('webcam');
const captureCanvas = byId<HTMLCanvasElement>('capture-canvas');
const overlay = byId<HTMLDivElement>('game-overlay');
const overlayTitle = byId<HTMLHeadingElement>('overlay-title');
const overlayCopy = byId<HTMLParagraphElement>('overlay-copy');
const startButton = byId<HTMLButtonElement>('start-button');
const soundToggle = byId<HTMLButtonElement>('sound-toggle');
const playerNameInput = byId<HTMLInputElement>('player-name');
const scoreValue = byId<HTMLElement>('score-value');
const roundLabel = byId<HTMLElement>('round-label');
const roundValue = byId<HTMLElement>('round-value');
const bestValue = byId<HTMLElement>('best-value');
const timeBonusValue = byId<HTMLParagraphElement>('time-bonus');
const leaderboardList = byId<HTMLOListElement>('leaderboard');
const powerupPanel = byId<HTMLElement>('powerup-panel');
const powerupList = byId<HTMLUListElement>('powerup-list');
const comboPanel = byId<HTMLElement>('combo-panel');
const comboMultiplier = byId<HTMLElement>('combo-multiplier');
const comboBar = byId<HTMLDivElement>('combo-bar');
const shakeToggle = byId<HTMLInputElement>('shake-toggle');
const hitStopToggle = byId<HTMLInputElement>('hitstop-toggle');
const controlModeSelect = byId<HTMLSelectElement>('control-mode');
const controlStatus = byId<HTMLParagraphElement>('control-status');
const connectionStatus = byId<HTMLSpanElement>('connection-status');
const connectionLabel = byId<HTMLSpanElement>('connection-label');
const nowPlaying = byId<HTMLDivElement>('now-playing');
const nowPlayingLabel = byId<HTMLSpanElement>('now-playing-label');
const trackTitle = byId<HTMLElement>('track-title');
const trackArtist = byId<HTMLSpanElement>('track-artist');
const trackLicense = byId<HTMLAnchorElement>('track-license');
const nextTrackButton = byId<HTMLButtonElement>('next-track');
const dismissNowPlayingButton = byId<HTMLButtonElement>('dismiss-now-playing');
const modeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')];

const profile = loadProfile();
let nowPlayingTimer: number | undefined;
const camera = new Camera();
const ambient = new AmbientBackground(byId<HTMLCanvasElement>('ambient-background'));
const audio = new AudioManager(showNowPlaying);
const handTracker = new HandTracker();
let game: Game | null = null;
let selectedMode: GameMode = 'classic';
let isPlaying = false;
let isStarting = false;
let powerupHudKey = '';
let controlStatusKey = '';

playerNameInput.value = profile.name;
bestValue.textContent = String(profile.best);
shakeToggle.checked = profile.shake;
hitStopToggle.checked = profile.hitStop;
controlModeSelect.value = profile.controlMode;
audio.setEnabled(profile.sound);
updateSoundButton();
ambient.start();

if (profile.sound) {
  showTrack(audio.track, 'Up next');
}

const leaderboard = new LeaderboardClient(renderLeaderboard, updateConnectionState);
leaderboard.connect();

function startGameWhenReady(): void {
  void startGame();
}

async function startGame(): Promise<void> {
  if (isStarting) return;
  isStarting = true;
  startButton.disabled = true;
  startButton.textContent = 'Requesting camera access…';

  try {
    await audio.unlock().catch(() => undefined);
    await camera.start(video);
    void handTracker.initialize();

    game ??= new Game(
      canvas,
      video,
      captureCanvas,
      handTracker,
      profile,
      audio,
      updateHud,
      finishGame,
    );
    game.start(selectedMode);
    isPlaying = true;
    setModeButtonsEnabled(false);
    overlay.hidden = true;
  } catch (error) {
    camera.stop();
    const message = error instanceof Error ? error.message : 'Could not start the camera.';
    showOverlay('We need to see your hands', message, 'Try again');
    setModeButtonsEnabled(true);
  } finally {
    isStarting = false;
    startButton.disabled = false;
    startButton.textContent = 'Enable camera & play';
  }
}

function updateHud(snapshot: GameSnapshot): void {
  scoreValue.textContent = String(snapshot.score);

  if (snapshot.mode === 'classic') {
    roundLabel.textContent = 'Round';
    roundValue.textContent = `${Math.min(snapshot.round, 10)}/10`;
  } else {
    roundLabel.textContent = 'Time';
    roundValue.textContent = formatTime(snapshot.timeLeft);
  }

  timeBonusValue.hidden = snapshot.mode !== 'timeAttack';
  timeBonusValue.textContent = `Bonus time: ${snapshot.timeBonusRemaining} s`;
  timeBonusValue.classList.toggle('is-empty', snapshot.timeBonusRemaining <= 0);

  updatePowerupHud(snapshot.powerupEffects);
  updateComboHud(snapshot.combo);
  updateControlStatus(snapshot.hand);
  ambient.setIntensity(snapshot.combo.multiplier >= 2 ? (snapshot.combo.multiplier - 1) / 3 : 0);
}

function updateControlStatus(hand: GameSnapshot['hand']): void {
  let text: string;

  if (profile.controlMode === 'silhouette') {
    text = 'Classic silhouette';
  } else if (!hand.available) {
    text = 'Hand tracking not ready — silhouette fallback';
  } else if (!hand.active) {
    text = 'Hand tracking ready — show your hands';
  } else {
    text = 'Hand tracking active';
  }

  if (text === controlStatusKey) return;
  controlStatusKey = text;
  controlStatus.textContent = text;
}

function updateComboHud(combo: GameSnapshot['combo']): void {
  comboPanel.hidden = combo.multiplier < 2 || combo.remaining <= 0;
  comboMultiplier.textContent = `x${combo.multiplier}`;
  comboBar.style.width = `${Math.max(0, Math.min(100, (combo.remaining / combo.window) * 100))}%`;
}

function updatePowerupHud(effects: GameSnapshot['powerupEffects']): void {
  const labels: string[] = [];
  if (effects.freeze > 0) labels.push(`Freeze ${effects.freeze.toFixed(1)} s`);
  if (effects.double > 0) labels.push(`Double points ${effects.double.toFixed(1)} s`);

  const key = labels.join('|');
  if (key === powerupHudKey) return;
  powerupHudKey = key;

  powerupPanel.hidden = labels.length === 0;
  powerupList.replaceChildren(
    ...labels.map((label) => {
      const item = document.createElement('li');
      item.textContent = label;
      return item;
    }),
  );
}

function finishGame(result: GameResult): void {
  isPlaying = false;
  camera.stop();
  handTracker.reset();
  setModeButtonsEnabled(true);

  const isNewRecord = result.score > profile.best;
  if (isNewRecord) {
    profile.best = result.score;
    saveProfile(profile);
    bestValue.textContent = String(profile.best);
  }

  const playerName = sanitizeLocalName(playerNameInput.value);
  leaderboard.submit(playerName, result.score, result.mode);

  const title = isNewRecord ? 'New personal best!' : 'Game over';
  const modeLabel = result.mode === 'classic' ? 'classic mode' : 'time attack';
  showOverlay(
    title,
    `You scored ${result.score} ${result.score === 1 ? 'point' : 'points'} in ${modeLabel}. ` +
      (isNewRecord ? 'The webcam has never seen reflexes like that!' : 'Can you beat it?'),
    'Play again',
  );
}

function showOverlay(title: string, copy: string, buttonLabel: string): void {
  overlayTitle.textContent = title;
  overlayCopy.textContent = copy;
  startButton.textContent = buttonLabel;
  overlay.hidden = false;
}

function setModeButtonsEnabled(enabled: boolean): void {
  for (const button of modeButtons) button.disabled = !enabled;
}

function renderLeaderboard(scores: ScoreEntry[]): void {
  leaderboardList.replaceChildren();

  if (scores.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'No scores yet. Be the first!';
    leaderboardList.append(empty);
    return;
  }

  for (const [index, entry] of scores.entries()) {
    const item = document.createElement('li');
    item.className = 'leaderboard-entry';

    const rank = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = String(index + 1).padStart(2, '0');

    const identity = document.createElement('span');
    identity.className = 'player';
    identity.textContent = entry.name;

    const mode = document.createElement('small');
    mode.textContent = entry.mode === 'classic' ? 'Classic' : '90 s';
    identity.append(mode);

    const points = document.createElement('strong');
    points.textContent = String(entry.score);

    item.append(rank, identity, points);
    leaderboardList.append(item);
  }
}

function showNowPlaying(track: MusicTrack): void {
  showTrack(track, 'Now playing');
}

function showTrack(track: MusicTrack, label: string): void {
  nowPlayingLabel.textContent = label;
  trackTitle.textContent = track.title;
  trackArtist.textContent = track.artist;
  trackLicense.textContent = track.license;
  trackLicense.href = track.licenseUrl;
  nowPlaying.hidden = false;

  if (nowPlayingTimer !== undefined) window.clearTimeout(nowPlayingTimer);
  nowPlayingTimer = window.setTimeout(() => {
    nowPlaying.hidden = true;
  }, 12000);
}

function updateConnectionState(state: ConnectionState): void {
  connectionStatus.dataset.state = state;
  connectionLabel.textContent =
    state === 'online'
      ? 'Live ranking'
      : state === 'connecting'
        ? 'Connecting leaderboard…'
        : 'Leaderboard offline';
}

function updateSoundButton(): void {
  soundToggle.textContent = profile.sound ? '🔊' : '🔇';
  soundToggle.setAttribute('aria-pressed', String(profile.sound));
  soundToggle.setAttribute('aria-label', profile.sound ? 'Mute sound' : 'Enable sound');
}

function sanitizeLocalName(value: string): string {
  return value.trim().slice(0, 16) || 'Anonymous';
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

startButton.addEventListener('click', startGameWhenReady);

soundToggle.addEventListener('click', () => {
  profile.sound = !profile.sound;
  audio.setEnabled(profile.sound);
  saveProfile(profile);
  updateSoundButton();

  if (profile.sound) {
    showTrack(audio.track, 'Up next');
  } else {
    nowPlaying.hidden = true;
  }
});

playerNameInput.addEventListener('input', () => {
  profile.name = playerNameInput.value.slice(0, 16);
  saveProfile(profile);
});

shakeToggle.addEventListener('change', () => {
  profile.shake = shakeToggle.checked;
  saveProfile(profile);
});

hitStopToggle.addEventListener('change', () => {
  profile.hitStop = hitStopToggle.checked;
  saveProfile(profile);
});

controlModeSelect.addEventListener('change', () => {
  profile.controlMode = controlModeSelect.value === 'silhouette' ? 'silhouette' : 'hands';
  saveProfile(profile);
  controlStatusKey = '';
});
for (const button of modeButtons) {
  button.addEventListener('click', () => {
    if (isPlaying) return;
    const mode = button.dataset.mode;
    if (mode !== 'classic' && mode !== 'timeAttack') return;
    selectedMode = mode;

    for (const candidate of modeButtons) {
      const selected = candidate === button;
      candidate.classList.toggle('is-active', selected);
      candidate.setAttribute('aria-pressed', String(selected));
    }
  });
}

nextTrackButton.addEventListener('click', () => {
  if (!profile.sound) {
    profile.sound = true;
    audio.setEnabled(true);
    saveProfile(profile);
    updateSoundButton();
  }
  audio.nextTrack();
  showTrack(audio.track, 'Up next');
});

dismissNowPlayingButton.addEventListener('click', () => {
  if (nowPlayingTimer !== undefined) window.clearTimeout(nowPlayingTimer);
  nowPlaying.hidden = true;
});

window.addEventListener('beforeunload', () => {
  camera.stop();
  handTracker.close();
  ambient.destroy();
  leaderboard.disconnect();
});
