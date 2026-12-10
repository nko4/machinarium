export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  sourceUrl: string;
  license: string;
  licenseUrl: string;
}

export const MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    id: '8bit-dungeon-level',
    title: '8bit Dungeon Level',
    artist: 'Kevin MacLeod',
    url: '/assets/audio/8bit-dungeon-level.mp3',
    sourceUrl: 'https://incompetech.com/music/royalty-free/music.html',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    id: 'electrodoodle',
    title: 'Electrodoodle',
    artist: 'Kevin MacLeod',
    url: '/assets/audio/electrodoodle.mp3',
    sourceUrl: 'https://incompetech.com/music/royalty-free/music.html',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    id: 'voxel-revolution',
    title: 'Voxel Revolution',
    artist: 'Kevin MacLeod',
    url: '/assets/audio/voxel-revolution.mp3',
    sourceUrl: 'https://incompetech.com/music/royalty-free/music.html',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
];

const coinUrl = '/assets/audio/coin.ogg';

export class AudioManager {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private coinBuffer: AudioBuffer | null = null;
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private enabled = true;
  private currentTrack: MusicTrack = MUSIC_TRACKS[Math.floor(Math.random() * MUSIC_TRACKS.length)];

  constructor(private readonly onTrackStart?: (track: MusicTrack) => void) {}

  get track(): MusicTrack {
    return this.currentTrack;
  }

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.enabled ? 1 : 0;
      this.masterGain.connect(this.context.destination);
      void this.loadSounds();
    }

    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(enabled ? 1 : 0, this.context.currentTime, 0.02);
    }
    if (enabled) void this.startMusic();
  }

  nextTrack(): void {
    const currentIndex = MUSIC_TRACKS.findIndex((track) => track.id === this.currentTrack.id);
    this.currentTrack = MUSIC_TRACKS[(currentIndex + 1) % MUSIC_TRACKS.length];

    if (!this.context) {
      void this.unlock().catch(() => undefined);
      return;
    }

    this.musicSource?.stop();
    this.musicSource = null;
    this.musicBuffer = null;
    void this.unlock().catch(() => undefined);
    void this.loadMusic();
  }

  playCoin(pitch = 1): void {
    if (!this.context || !this.masterGain || !this.coinBuffer || !this.enabled) return;

    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.coinBuffer;
    source.playbackRate.value = 1 + Math.max(0, pitch - 1) * 0.08;
    gain.gain.value = 0.45;
    source.connect(gain);
    gain.connect(this.masterGain);
    source.start();
  }

  playJump(): void {
    if (!this.context || !this.masterGain || !this.enabled) return;

    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(320, now);
    oscillator.frequency.exponentialRampToValueAtTime(760, now + 0.12);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    oscillator.connect(gain);
    gain.connect(this.masterGain);
    oscillator.start(now);
    oscillator.stop(now + 0.17);
  }

  private async loadSounds(): Promise<void> {
    await Promise.all([this.loadCoin(), this.loadMusic()]);
  }

  private async loadCoin(): Promise<void> {
    if (!this.context) return;

    try {
      const response = await fetch(coinUrl);
      const data = await response.arrayBuffer();
      this.coinBuffer = await this.context.decodeAudioData(data);
    } catch {
      // The game remains fully playable without sound effects.
    }
  }

  private async loadMusic(): Promise<void> {
    if (!this.context) return;

    const track = this.currentTrack;
    try {
      const response = await fetch(track.url);
      const data = await response.arrayBuffer();
      const buffer = await this.context.decodeAudioData(data);
      if (track.id !== this.currentTrack.id) return;
      this.musicBuffer = buffer;
      this.startMusic();
    } catch {
      // The game remains fully playable without music.
    }
  }

  private startMusic(): void {
    if (!this.context || !this.masterGain || this.musicSource || !this.enabled) return;
    if (!this.musicBuffer) return;

    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = this.musicBuffer;
    source.loop = true;
    gain.gain.value = 0.16;
    source.connect(gain);
    gain.connect(this.masterGain);
    source.start();
    this.musicSource = source;
    this.onTrackStart?.(this.currentTrack);
  }
}
