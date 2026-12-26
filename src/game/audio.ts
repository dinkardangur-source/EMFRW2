/**
 * Hybrid Studio Audio + Procedural Web Audio 3D Spatial SFX & Adaptive Music Engine.
 * Plays authentic recorded Himalayan orchestral theme, coronation fanfare, and studio WAV SFX
 * with Web Audio stereo panning, distance attenuation, canyon reverb, pitch jitter,
 * and automatic procedural fallback when offline or decoding fails.
 */

export const AUDIO_ASSETS = {
  musicTheme: '/assets/aistudio/himalayan_theme_1cd4e3c5.ogg',
  coronationFanfare: '/assets/aistudio/coronation_fanfare_0c849b80.ogg',
  bell: '/assets/aistudio/sfx_bell_677bf7fc.wav',
  build: '/assets/aistudio/sfx_build_1234c878.wav',
  click: '/assets/aistudio/sfx_click_67efea78.wav',
  combat: '/assets/aistudio/sfx_combat_53009f7a.wav',
  diplomacy: '/assets/aistudio/sfx_diplomacy_9a089440.wav',
  khukuri: '/assets/aistudio/sfx_khukuri_7fb401b3.wav',
  march: '/assets/aistudio/sfx_march_bc6e0ded.wav',
  victory: '/assets/aistudio/sfx_victory_5948e46a.wav',
} as const;

export type AudioAssetKey = keyof typeof AUDIO_ASSETS;

export interface SpatialPoint {
  x: number;
  z: number;
}

export interface SpatialMix {
  gain: number;
  pan: number;
}

/** Pure helper computing 3D distance rolloff and screen-relative stereo pan. */
export function computeSpatialMix(
  srcX: number,
  srcZ: number,
  listenerX: number,
  listenerZ: number,
  rightX: number,
  rightZ: number,
  maxDist = 42,
): SpatialMix {
  const dx = srcX - listenerX;
  const dz = srcZ - listenerZ;
  const dist = Math.hypot(dx, dz);
  if (dist >= maxDist) return { gain: 0, pan: 0 };

  const norm = Math.max(0, Math.min(1, dist / maxDist));
  // Smooth squared rolloff feels natural across isometric zoom levels
  const gain = Math.pow(1 - norm, 1.65);

  const lateral = dx * rightX + dz * rightZ;
  const panRaw = lateral / Math.max(8, maxDist * 0.42);
  const pan = Math.max(-0.92, Math.min(0.92, panRaw));
  return { gain, pan };
}

/** Clamp helper for normalized audio levels [0, 1]. */
export function clampAudioLevel(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

// D-minor pentatonic scale frequencies for Nepalese/Himalayan bansuri melody
const MELODY_PHRASES: ReadonlyArray<ReadonlyArray<{ freq: number; beat: number; dur: number }>> = [
  // Phrase 0: Noble valley theme (Dm)
  [
    { freq: 293.66, beat: 0, dur: 1.6 },   // D4
    { freq: 349.23, beat: 1.5, dur: 1.1 }, // F4
    { freq: 440.0, beat: 2.5, dur: 1.8 },  // A4
    { freq: 392.0, beat: 4.5, dur: 1.2 },  // G4
    { freq: 349.23, beat: 5.5, dur: 1.5 }, // F4
    { freq: 293.66, beat: 7.0, dur: 2.0 }, // D4
  ],
  // Phrase 1: Rising ridge (Bb)
  [
    { freq: 466.16, beat: 0, dur: 1.5 },   // Bb4
    { freq: 440.0, beat: 1.5, dur: 1.0 },  // A4
    { freq: 392.0, beat: 2.5, dur: 1.4 },  // G4
    { freq: 523.25, beat: 4.0, dur: 2.2 }, // C5
    { freq: 440.0, beat: 6.2, dur: 1.6 },  // A4
  ],
  // Phrase 2: Crystal spire (C)
  [
    { freq: 587.33, beat: 0, dur: 1.8 },   // D5
    { freq: 523.25, beat: 2.0, dur: 1.3 }, // C5
    { freq: 440.0, beat: 3.5, dur: 1.2 },  // A4
    { freq: 392.0, beat: 5.0, dur: 1.8 },  // G4
    { freq: 440.0, beat: 6.8, dur: 1.4 },  // A4
  ],
  // Phrase 3: Watchtower dusk (Am -> Dm)
  [
    { freq: 440.0, beat: 0, dur: 1.4 },    // A4
    { freq: 392.0, beat: 1.5, dur: 1.1 },  // G4
    { freq: 349.23, beat: 2.5, dur: 1.3 }, // F4
    { freq: 329.63, beat: 4.0, dur: 1.5 }, // E4
    { freq: 293.66, beat: 5.5, dur: 2.6 }, // D4
  ],
];

const CHORD_PROGRESSION: ReadonlyArray<{ root: number; fifth: number; third: number; arp: number[] }> = [
  { root: 73.42, fifth: 110.0, third: 174.61, arp: [146.83, 220.0, 293.66, 220.0, 174.61, 220.0, 293.66, 349.23] }, // Dm
  { root: 58.27, fifth: 87.31, third: 146.83, arp: [116.54, 174.61, 233.08, 174.61, 146.83, 233.08, 293.66, 233.08] }, // Bb
  { root: 65.41, fifth: 98.0, third: 164.81, arp: [130.81, 196.0, 261.63, 196.0, 164.81, 261.63, 329.63, 261.63] },  // C
  { root: 55.0, fifth: 82.41, third: 130.81, arp: [110.0, 164.81, 220.0, 164.81, 130.81, 220.0, 261.63, 196.0] },   // Am
];

class SoundEngine {
  enabled = true;
  volume = 0.85;
  musicEnabled = true;
  musicVolume = 0.78;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;

  // Ambient wind layer nodes
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  // Adaptive music scheduler & recorded asset state
  private musicTimer: number | null = null;
  private musicStarted = false;
  private barIndex = 0;
  private battleIntensity = 0; // 0 = peaceful, 1 = fierce siege/battle
  private targetBattleIntensity = 0;

  // Decoded real audio buffers & music playback handles
  private assetBuffers: Partial<Record<AudioAssetKey, AudioBuffer>> = {};
  private assetLoading = false;
  private themeSource: AudioBufferSourceNode | null = null;
  private themeGain: GainNode | null = null;
  private themeHtmlAudio: HTMLAudioElement | null = null;
  private themeFailed = false;
  private fanfareSource: AudioBufferSourceNode | null = null;
  private fanfarePlaying = false;
  private pendingFanfare = false;
  private gestureBound = false;

  // 3D listener state (camera target + screen-right basis)
  private listenerX = 1024;
  private listenerZ = 1024;
  private rightX = 1;
  private rightZ = 0;

  // Per-sound jitter / anti-spam throttle clocks
  private lastPlayed: Record<string, number> = {};

  private syncBusGains(): void {
    if (this.themeHtmlAudio) {
      const target = this.enabled && this.musicEnabled ? this.volume * this.musicVolume * (this.fanfarePlaying ? 0.32 : 0.92) : 0;
      this.themeHtmlAudio.volume = Math.max(0, Math.min(1, target));
    }
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const master = this.enabled ? this.volume : 0;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(1.0, now, 0.03);
    const mus = this.musicEnabled ? this.musicVolume : 0;
    this.musicGain.gain.setTargetAtTime(mus, now, 0.08);
    if (this.themeGain) {
      const duck = this.fanfarePlaying ? 0.35 : 1.0;
      const battleLift = 1.0 + this.battleIntensity * 0.14;
      this.themeGain.gain.setTargetAtTime(duck * battleLift, now, 0.18);
    }
  }

  setVolume(v: number): void {
    this.volume = clampAudioLevel(v);
    this.syncBusGains();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = clampAudioLevel(v);
    this.syncBusGains();
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    this.syncBusGains();
    if (on) {
      this.init();
      if (this.ctx && !this.themeSource && this.assetBuffers.musicTheme) {
        this.onThemeBufferReady();
      } else if (this.ctx && !this.musicStarted) {
        this.startMusicLoop();
      } else if (this.themeHtmlAudio && this.themeHtmlAudio.paused && this.enabled) {
        this.themeHtmlAudio.play().catch(() => {});
      }
    } else if (this.themeHtmlAudio && !this.themeHtmlAudio.paused) {
      this.themeHtmlAudio.pause();
    }
  }

  /** Explicitly unlock audio, unmute music if needed, and start the Himalayan theme immediately. */
  playThemeNow(): void {
    this.enabled = true;
    this.musicEnabled = true;
    if (this.musicVolume < 0.25) this.musicVolume = 0.78;
    if (this.volume < 0.25) this.volume = 0.85;
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.fanfareSource) {
      try {
        this.fanfareSource.stop();
        this.fanfareSource.disconnect();
      } catch {
        // Ignore already-stopped fanfare
      }
      this.fanfareSource = null;
      this.fanfarePlaying = false;
    }
    if (this.assetBuffers.musicTheme && !this.themeSource) {
      this.onThemeBufferReady();
    } else if (this.themeHtmlAudio && this.themeHtmlAudio.paused) {
      this.themeHtmlAudio.play().catch(() => {});
    }
    this.syncBusGains();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.syncBusGains();
    if (this.themeHtmlAudio) {
      if (on && this.musicEnabled) {
        this.themeHtmlAudio.play().catch(() => {});
      } else {
        this.themeHtmlAudio.pause();
      }
    }
  }

  setListener(x: number, z: number, rightX: number, rightZ: number): void {
    this.listenerX = x;
    this.listenerZ = z;
    const len = Math.hypot(rightX, rightZ) || 1;
    this.rightX = rightX / len;
    this.rightZ = rightZ / len;
  }

  setBattleIntensity(v: number): void {
    this.targetBattleIntensity = Math.max(0, Math.min(1, v));
  }

  setWeatherAmbience(weather: 'clear' | 'rain' | 'snow'): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    if (weather === 'rain') {
      this.windFilter.frequency.setTargetAtTime(1250, now, 0.6);
      this.windGain.gain.setTargetAtTime(0.065, now, 0.6);
    } else if (weather === 'snow') {
      this.windFilter.frequency.setTargetAtTime(520, now, 0.6);
      this.windGain.gain.setTargetAtTime(0.048, now, 0.6);
    } else {
      this.windFilter.frequency.setTargetAtTime(340, now, 0.6);
      this.windGain.gain.setTargetAtTime(0.02, now, 0.6);
    }
  }

  get isMusicPlaying(): boolean {
    const htmlPlaying = !!(this.themeHtmlAudio && !this.themeHtmlAudio.paused);
    const bufPlaying = !!this.themeSource;
    return (this.musicStarted || htmlPlaying || bufPlaying) && this.enabled && this.musicEnabled && this.volume > 0.001 && this.musicVolume > 0.001;
  }

  /** Attach one-time global gesture listeners so background music starts on the player's first tap/click/key. */
  bindAutoUnlock(): void {
    if (typeof window === 'undefined' || this.gestureBound) return;
    this.gestureBound = true;
    // Start fetching/decoding assets immediately (stays suspended until first user gesture)
    this.init();
    const unlock = () => {
      this.init();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('touchstart', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('touchstart', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.enabled && this.musicEnabled && this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    });
  }

  private async preloadAssets(): Promise<void> {
    if (this.assetLoading || !this.ctx || typeof fetch === 'undefined') return;
    this.assetLoading = true;
    const ctx = this.ctx;
    const entries = Object.entries(AUDIO_ASSETS) as Array<[AudioAssetKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const arr = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(arr);
          this.assetBuffers[key] = buf;
          if (key === 'musicTheme') {
            this.onThemeBufferReady();
          } else if (key === 'coronationFanfare' && this.pendingFanfare) {
            this.pendingFanfare = false;
            this.coronationFanfare();
          }
        } catch {
          if (key === 'musicTheme') {
            this.themeFailed = true;
            this.startHtmlThemeFallback();
          }
        }
      }),
    );
  }

  private onThemeBufferReady(): void {
    if (!this.ctx || !this.musicGain || this.themeSource) return;
    const buf = this.assetBuffers.musicTheme;
    if (!buf) return;
    // Stop HTML fallback & procedural synth bars now that the studio theme decoded cleanly
    if (this.themeHtmlAudio) {
      this.themeHtmlAudio.pause();
      this.themeHtmlAudio = null;
    }
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.themeGain = this.ctx.createGain();
    this.themeGain.gain.value = this.fanfarePlaying ? 0.35 : 1.0;
    src.connect(this.themeGain);
    this.themeGain.connect(this.musicGain);
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    src.start(0);
    this.themeSource = src;
    this.musicStarted = true;
    this.syncBusGains();
  }

  private startHtmlThemeFallback(): void {
    if (typeof Audio === 'undefined' || this.themeHtmlAudio || this.themeSource) return;
    try {
      const a = new Audio(AUDIO_ASSETS.musicTheme);
      a.loop = true;
      a.preload = 'auto';
      a.volume = this.enabled && this.musicEnabled ? Math.max(0, Math.min(1, this.volume * this.musicVolume * 0.92)) : 0;
      this.themeHtmlAudio = a;
      if (this.enabled && this.musicEnabled) {
        a.play().catch(() => {
          // Will retry on next user gesture
        });
      }
      if (this.musicTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    } catch {
      // Keep procedural music fallback active
    }
  }

  /** Plays a decoded real SFX sample with optional stereo spatialization, pitch jitter, and reverb. */
  private playBuffer(
    key: AudioAssetKey,
    vol = 0.75,
    spatial?: SpatialPoint,
    opts?: { pitchMin?: number; pitchMax?: number; wet?: number; maxDist?: number },
  ): boolean {
    if (!this.ctx || !this.sfxGain || !this.enabled || this.volume <= 0.001) return false;
    const buf = this.assetBuffers[key];
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const pMin = opts?.pitchMin ?? 0.96;
    const pMax = opts?.pitchMax ?? 1.04;
    src.playbackRate.value = pMin + Math.random() * (pMax - pMin);
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    const connected = this.connectSpatial(spatial, g, opts?.wet ?? 0.12, opts?.maxDist ?? 44);
    if (!connected) return true; // In range check handled; suppress fallback synth
    src.start(this.ctx.currentTime);
    return true;
  }

  init(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
      void this.preloadAssets();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncBusGains();
    if (this.themeHtmlAudio && this.themeHtmlAudio.paused && this.enabled && this.musicEnabled) {
      this.themeHtmlAudio.play().catch(() => {});
    }
    if (!this.musicStarted && this.musicEnabled) {
      this.startMusicLoop();
    }
  }

  private setupGraph(ctx: AudioContext): void {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.musicGain = ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(comp);
    comp.connect(ctx.destination);

    // Build procedural white & pink noise buffers
    const sr = ctx.sampleRate;
    const len = sr * 2;
    this.whiteNoise = ctx.createBuffer(1, len, sr);
    const wData = this.whiteNoise.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    this.pinkNoise = ctx.createBuffer(1, len, sr);
    const pData = this.pinkNoise.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    // Procedural canyon hall stereo impulse response (~1.55s)
    const irLen = Math.floor(sr * 1.55);
    const ir = ctx.createBuffer(2, irLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1 - i / irLen, 2.7);
        d[i] = (Math.random() * 2 - 1) * decay * 0.42;
      }
    }
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = ir;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.28;
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.masterGain);

    // Continuous subtle Himalayan breeze / weather layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.pinkNoise;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 360;
    this.windFilter.Q.value = 0.8;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.02;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.musicGain);
    windSrc.start();
  }

  private startMusicLoop(): void {
    if (this.musicStarted || typeof window === 'undefined') return;
    this.musicStarted = true;
    // Prefer decoded studio Himalayan theme whenever ready
    if (this.assetBuffers.musicTheme) {
      this.onThemeBufferReady();
      return;
    }
    // If asset failed to decode via Web Audio, use HTMLAudio fallback
    if (this.themeFailed) {
      this.startHtmlThemeFallback();
      return;
    }
    // Wait briefly for the real .ogg soundtrack; if still loading after 1.6s, start gentle procedural bars
    const BAR_MS = 4400; // ~109 BPM feel (8 eighth-ish beats per bar)
    this.musicTimer = window.setInterval(() => {
      if (this.themeSource || this.themeHtmlAudio) {
        if (this.musicTimer !== null) {
          window.clearInterval(this.musicTimer);
          this.musicTimer = null;
        }
        return;
      }
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.scheduleMusicBar();
    }, BAR_MS);
  }

  stopMusic(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.themeSource) {
      try {
        this.themeSource.stop();
        this.themeSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      this.themeSource = null;
    }
    if (this.themeHtmlAudio) {
      this.themeHtmlAudio.pause();
    }
    this.musicStarted = false;
  }

  /** Plays the grand Coronation Fanfare while smoothly ducking the looping Himalayan theme. */
  coronationFanfare(): void {
    if (!this.enabled || !this.musicEnabled || this.volume <= 0.001 || this.musicVolume <= 0.001) return;
    this.init();
    if (!this.ctx || !this.musicGain) {
      this.pendingFanfare = true;
      return;
    }
    const buf = this.assetBuffers.coronationFanfare;
    if (!buf) {
      this.pendingFanfare = true;
      return;
    }
    if (this.fanfareSource) {
      try {
        this.fanfareSource.stop();
        this.fanfareSource.disconnect();
      } catch {
        // Ignore already-stopped fanfare
      }
      this.fanfareSource = null;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.92;
    src.connect(g);
    g.connect(this.musicGain);
    this.fanfarePlaying = true;
    this.syncBusGains();
    src.onended = () => {
      if (this.fanfareSource === src) {
        this.fanfareSource = null;
      }
      this.fanfarePlaying = false;
      this.syncBusGains();
    };
    this.fanfareSource = src;
    src.start(this.ctx.currentTime);
  }

  private scheduleMusicBar(): void {
    if (!this.ctx || !this.musicGain || !this.enabled || !this.musicEnabled) return;
    if (this.volume <= 0.001 || this.musicVolume <= 0.001) return;

    // Smoothly adapt battle intensity
    this.battleIntensity += (this.targetBattleIntensity - this.battleIntensity) * 0.45;
    this.targetBattleIntensity *= 0.82;

    const ctx = this.ctx;
    const now = ctx.currentTime + 0.05;
    const beatSec = 0.55;
    const chord = CHORD_PROGRESSION[this.barIndex % CHORD_PROGRESSION.length];
    const phrase = MELODY_PHRASES[this.barIndex % MELODY_PHRASES.length];
    this.barIndex++;

    // 1. Warm Himalayan drone pad (D2/A2 chord progression)
    const padDur = beatSec * 8.4;
    for (const [freq, amp] of [
      [chord.root, 0.085],
      [chord.fifth, 0.055],
      [chord.third, 0.032],
    ] as const) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280 + this.battleIntensity * 260, now);
      filter.frequency.linearRampToValueAtTime(420 + this.battleIntensity * 220, now + padDur * 0.5);
      filter.frequency.linearRampToValueAtTime(260, now + padDur);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.75);
      gain.gain.setValueAtTime(amp * 0.9, now + padDur - 1.1);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + padDur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      if (this.reverbSend) gain.connect(this.reverbSend);
      osc.start(now);
      osc.stop(now + padDur + 0.1);
    }

    // 2. Plucked Himalayan lute / sarangi arpeggio
    chord.arp.forEach((f, idx) => {
      const t = now + idx * beatSec;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, t);
      filter.frequency.exponentialRampToValueAtTime(420, t + 0.45);
      const amp = (idx % 4 === 0 ? 0.055 : 0.036) * (0.9 + this.battleIntensity * 0.25);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.52);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain!);
      if (this.reverbSend && idx % 2 === 0) gain.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.56);
    });

    // 3. Bansuri / bamboo flute melody with soft breath & vibrato
    for (const note of phrase) {
      const t = now + note.beat * beatSec;
      const dur = note.dur * beatSec;
      const osc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq * 0.985, t);
      osc.frequency.exponentialRampToValueAtTime(note.freq, t + 0.09);

      vib.frequency.value = 5.1;
      vibGain.gain.value = note.freq * 0.009;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      const amp = 0.058 * (1 - this.battleIntensity * 0.15);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.11);
      gain.gain.setValueAtTime(amp * 0.85, t + dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);

      osc.connect(gain);
      gain.connect(this.musicGain!);
      if (this.reverbSend) gain.connect(this.reverbSend);
      osc.start(t);
      vib.start(t);
      osc.stop(t + dur + 0.08);
      vib.stop(t + dur + 0.08);

      // Breath whisper on flute attack
      if (this.whiteNoise) {
        const br = ctx.createBufferSource();
        br.buffer = this.whiteNoise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = note.freq * 2.2;
        bp.Q.value = 3.2;
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.0005, t);
        bg.gain.linearRampToValueAtTime(0.012, t + 0.06);
        bg.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
        br.connect(bp);
        bp.connect(bg);
        bg.connect(this.musicGain!);
        br.start(t);
        br.stop(t + 0.28);
      }
    }

    // 4. Madal / Taiko war drum pulse (always soft pulse; swells dynamically in battle!)
    const drumVol = 0.045 + this.battleIntensity * 0.13;
    const drumHits = this.battleIntensity > 0.35 ? [0, 1.5, 2, 3, 4, 5.5, 6, 7] : [0, 4];
    for (const beat of drumHits) {
      const t = now + beat * beatSec;
      const accent = beat === 0 || beat === 4 ? 1.0 : 0.62;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beat === 0 ? 96 : 118, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(drumVol * accent, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.34);
      osc.connect(gain);
      gain.connect(this.musicGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    }
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed[key] || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  /** Connects a source node through stereo panning + distance attenuation to the SFX bus (+ optional reverb). */
  private connectSpatial(
    spatial: SpatialPoint | undefined,
    node: AudioNode,
    wetAmt = 0.08,
    maxDist = 42,
  ): { gain: number; out: AudioNode } | null {
    if (!this.ctx || !this.sfxGain || !this.enabled || this.volume <= 0.001) return null;
    let mix: SpatialMix = { gain: 1, pan: 0 };
    if (spatial) {
      mix = computeSpatialMix(
        spatial.x,
        spatial.z,
        this.listenerX,
        this.listenerZ,
        this.rightX,
        this.rightZ,
        maxDist,
      );
      if (mix.gain <= 0.025) return null;
    }

    const distGain = this.ctx.createGain();
    distGain.gain.value = mix.gain;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = mix.pan;
      node.connect(distGain);
      distGain.connect(panner);
      panner.connect(this.sfxGain);
      if (wetAmt > 0 && this.reverbSend) {
        const wet = this.ctx.createGain();
        wet.gain.value = wetAmt * mix.gain;
        panner.connect(wet);
        wet.connect(this.reverbSend);
      }
      return { gain: mix.gain, out: panner };
    }

    node.connect(distGain);
    distGain.connect(this.sfxGain);
    return { gain: mix.gain, out: distGain };
  }

  private playNoise(
    buffer: AudioBuffer | null,
    freq: number,
    endFreq: number,
    q: number,
    filterType: BiquadFilterType,
    dur: number,
    vol: number,
    spatial?: SpatialPoint,
    wet = 0.08,
  ): void {
    if (!this.ctx || !buffer || !this.enabled || this.volume <= 0.001) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freq), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0005, vol), now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);

    src.connect(filter);
    filter.connect(g);
    if (!this.connectSpatial(spatial, g, wet)) return;
    const offset = Math.random() * Math.max(0, buffer.duration - dur - 0.05);
    src.start(now, offset, dur + 0.02);
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.07,
    spatial?: SpatialPoint,
    wet = 0.06,
  ): void {
    if (!this.ctx || !this.enabled || this.volume <= 0.001) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    g.gain.setValueAtTime(Math.max(0.0005, vol), now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    osc.connect(g);
    if (!this.connectSpatial(spatial, g, wet)) return;
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // ── REALISTIC 3D MINING & GATHERING ─────────────────────────────────────────

  /** Wood axe chop or wheat scythe swish */
  chop(resType: 'wood' | 'food' = 'wood', spatial?: SpatialPoint): void {
    if (!this.canPlay('chop', 140)) return;
    const j = 0.9 + Math.random() * 0.22;
    if (resType === 'food') {
      // Soft sweeping scythe cutting wheat stalks
      this.playNoise(this.whiteNoise, 2200 * j, 680 * j, 1.8, 'bandpass', 0.14, 0.085, spatial, 0.05);
      return;
    }
    // Woody axe thunk + splinter crack
    this.tone(195 * j, 78 * j, 0.09, 'triangle', 0.12, spatial, 0.08);
    this.playNoise(this.pinkNoise, 950 * j, 340 * j, 2.2, 'bandpass', 0.09, 0.11, spatial, 0.08);
  }

  /** Metallic pickaxe ring on rock, gold vein shimmer, or crystal harmonic chime */
  mine(resType: 'stone' | 'gold' | 'crystal' = 'stone', spatial?: SpatialPoint): void {
    if (!this.canPlay('mine', 150)) return;
    const j = 0.92 + Math.random() * 0.18;
    if (resType === 'crystal') {
      // Shimmering crystal chime + glassy clink
      this.tone(1480 * j, 1760 * j, 0.22, 'sine', 0.085, spatial, 0.3);
      this.tone(2217 * j, 1975 * j, 0.16, 'triangle', 0.05, spatial, 0.32);
      this.playNoise(this.whiteNoise, 4600, 2600, 4.0, 'bandpass', 0.08, 0.045, spatial, 0.2);
      return;
    }
    // Steel pickaxe clang + crumbling rock gravel
    const ring = resType === 'gold' ? 2150 * j : 1620 * j;
    this.tone(ring, ring * 0.88, 0.12, 'sine', 0.075, spatial, 0.18);
    this.tone(ring * 1.47, ring * 1.25, 0.09, 'triangle', 0.042, spatial, 0.16);
    this.playNoise(this.pinkNoise, 1900 * j, 520, 1.4, 'bandpass', 0.11, 0.12, spatial, 0.1);
    this.tone(145 * j, 62, 0.07, 'triangle', 0.085, spatial, 0.04);
  }

  // ── REALISTIC 3D COMBAT & ATTACKING ─────────────────────────────────────────

  /** Khukuri steel slash + metallic clash + armor thud */
  swordHit(spatial?: SpatialPoint): void {
    if (!this.canPlay('sword', 95)) return;
    if (this.playBuffer('khukuri', 0.42, spatial, { pitchMin: 0.92, pitchMax: 1.09, wet: 0.14 })) return;
    const j = 0.86 + Math.random() * 0.28;
    // Steel blade clash ring
    this.tone(1180 * j, 680 * j, 0.11, 'sawtooth', 0.045, spatial, 0.15);
    this.tone(2380 * j, 1740 * j, 0.09, 'sine', 0.036, spatial, 0.16);
    // Blade slash air burst + meaty impact thump
    this.playNoise(this.whiteNoise, 2800 * j, 750, 1.8, 'bandpass', 0.09, 0.085, spatial, 0.1);
    this.tone(165 * j, 52, 0.1, 'triangle', 0.125, spatial, 0.06);
  }

  /** Heavy mounted Thakuri cavalry lance charge impact */
  cavalryCharge(spatial?: SpatialPoint): void {
    if (!this.canPlay('charge', 150)) return;
    if (this.playBuffer('combat', 0.52, spatial, { pitchMin: 0.92, pitchMax: 1.05, wet: 0.18 })) return;
    const j = 0.9 + Math.random() * 0.2;
    this.tone(130 * j, 42, 0.18, 'triangle', 0.18, spatial, 0.12);
    this.tone(920 * j, 360 * j, 0.13, 'sawtooth', 0.055, spatial, 0.18);
    this.playNoise(this.pinkNoise, 1400, 260, 1.2, 'bandpass', 0.16, 0.14, spatial, 0.12);
  }

  /** Crisp bowstring twang + whistling arrow release */
  arrow(spatial?: SpatialPoint): void {
    if (!this.canPlay('arrow', 65)) return;
    const j = 0.92 + Math.random() * 0.18;
    // Bowstring twang
    this.tone(265 * j, 145 * j, 0.09, 'triangle', 0.075, spatial, 0.08);
    // Air zip whoosh
    this.playNoise(this.whiteNoise, 3400 * j, 1100 * j, 3.0, 'bandpass', 0.12, 0.055, spatial, 0.08);
  }

  /** Arcane tower / crystal projectile beam */
  magic(spatial?: SpatialPoint): void {
    if (!this.canPlay('magic', 95)) return;
    const j = 0.94 + Math.random() * 0.14;
    this.tone(520 * j, 1280 * j, 0.16, 'sine', 0.065, spatial, 0.34);
    this.tone(780 * j, 1560 * j, 0.13, 'triangle', 0.032, spatial, 0.3);
  }

  /** Deep siege impact when troops strike a Shrine or Imperial Congress */
  landmarkHit(spatial?: SpatialPoint): void {
    if (!this.canPlay('siege', 200)) return;
    if (this.playBuffer('combat', 0.62, spatial, { pitchMin: 0.84, pitchMax: 0.94, wet: 0.28, maxDist: 52 })) return;
    const j = 0.9 + Math.random() * 0.2;
    this.tone(110 * j, 38, 0.22, 'triangle', 0.16, spatial, 0.26);
    this.tone(620 * j, 320 * j, 0.14, 'sine', 0.045, spatial, 0.28);
    this.playNoise(this.pinkNoise, 780, 180, 1.3, 'lowpass', 0.18, 0.11, spatial, 0.22);
  }

  /** Generic hit wrapper (used by lightning strikes / building hits) */
  hit(spatial?: SpatialPoint): void {
    this.swordHit(spatial);
  }

  /** Low beastly growl / monster attack */
  monsterAttack(spatial?: SpatialPoint): void {
    if (!this.canPlay('mAtk', 180)) return;
    if (this.playBuffer('combat', 0.34, spatial, { pitchMin: 0.78, pitchMax: 0.88, wet: 0.16 })) return;
    const j = 0.85 + Math.random() * 0.25;
    this.tone(125 * j, 62 * j, 0.16, 'sawtooth', 0.065, spatial, 0.14);
    this.playNoise(this.pinkNoise, 460 * j, 180, 2.2, 'bandpass', 0.14, 0.095, spatial, 0.12);
  }

  /** Victory fanfare + triumphant chord on monster kill or shrine capture */
  kill(spatial?: SpatialPoint): void {
    if (this.playBuffer('victory', 0.5, spatial, { pitchMin: 0.98, pitchMax: 1.03, wet: 0.25, maxDist: 64 })) return;
    this.tone(240, 68, 0.22, 'sawtooth', 0.075, spatial, 0.2);
    this.playNoise(this.pinkNoise, 1200, 240, 1.4, 'bandpass', 0.22, 0.11, spatial, 0.18);
    setTimeout(() => this.tone(587.33, 880, 0.22, 'triangle', 0.055, spatial, 0.25), 55);
  }

  /** Triumphant kingdom victory stinger */
  victory(): void {
    if (this.playBuffer('victory', 0.65, undefined, { pitchMin: 1, pitchMax: 1, wet: 0.28 })) return;
    this.kill();
  }

  // ── REALISTIC 3D MARCHING & CAVALRY HOOFBEATS ──────────────────────────────

  /**
   * Rhythmic 3D footsteps for marching infantry/archers and clip-clop hooves for cavalry.
   * Call once per stride interval (~0.40s) while squads are moving.
   */
  marchStep(hasInfantry: boolean, hasCavalry: boolean, squadSize = 1, spatial?: SpatialPoint): void {
    if (!this.canPlay('step', 220)) return;
    const density = Math.min(1.6, 0.72 + Math.log10(Math.max(1, squadSize)) * 0.45);
    if (hasInfantry) {
      const j = 0.88 + Math.random() * 0.24;
      // Heavy boot crunch on grass/soil
      this.playNoise(this.pinkNoise, 420 * j, 160, 1.1, 'bandpass', 0.09, 0.085 * density, spatial, 0.06);
      this.tone(92 * j, 48, 0.07, 'sine', 0.055 * density, spatial, 0.04);
      // Slight staggered second boot in a formation
      if (squadSize >= 4) {
        setTimeout(() => {
          const j2 = 0.9 + Math.random() * 0.2;
          this.playNoise(this.pinkNoise, 480 * j2, 175, 1.2, 'bandpass', 0.085, 0.06 * density, spatial, 0.05);
        }, 70 + Math.floor(Math.random() * 35));
      }
    }
    if (hasCavalry) {
      const j = 0.92 + Math.random() * 0.16;
      // Double hollow clip-clop horse hoofbeats
      this.tone(360 * j, 145 * j, 0.055, 'triangle', 0.062 * density, spatial, 0.09);
      this.playNoise(this.pinkNoise, 720 * j, 260, 1.8, 'bandpass', 0.055, 0.045 * density, spatial, 0.06);
      setTimeout(() => {
        this.tone(430 * j, 168 * j, 0.05, 'triangle', 0.05 * density, spatial, 0.08);
      }, 95);
    }
  }

  /** Heroic war horn & command drum when dispatching troops */
  march(spatial?: SpatialPoint): void {
    if (!this.canPlay('marchCmd', 160)) return;
    if (this.playBuffer('march', 0.52, spatial, { pitchMin: 0.96, pitchMax: 1.04, wet: 0.22 })) return;
    // Deep brass-like horn fifth
    this.tone(220, 293.66, 0.22, 'sawtooth', 0.055, spatial, 0.28);
    this.tone(110, 146.83, 0.26, 'triangle', 0.085, spatial, 0.22);
    // Double command drum tap
    this.tone(125, 52, 0.14, 'sine', 0.12, spatial, 0.1);
    setTimeout(() => this.tone(145, 58, 0.15, 'sine', 0.1, spatial, 0.1), 110);
  }

  // ── UI & KINGDOM SFX ────────────────────────────────────────────────────────

  click(): void {
    if (!this.canPlay('uiClick', 45)) return;
    if (this.playBuffer('click', 0.48, undefined, { pitchMin: 0.97, pitchMax: 1.04, wet: 0.04 })) return;
    this.tone(620, 480, 0.05, 'triangle', 0.045);
  }

  diplomacy(): void {
    if (!this.canPlay('diplomacy', 160)) return;
    if (this.playBuffer('diplomacy', 0.58, undefined, { pitchMin: 0.99, pitchMax: 1.02, wet: 0.25 })) return;
    this.summon();
  }

  build(): void {
    if (this.playBuffer('build', 0.55, undefined, { pitchMin: 0.96, pitchMax: 1.04, wet: 0.18 })) return;
    this.playNoise(this.pinkNoise, 820, 280, 1.6, 'bandpass', 0.11, 0.085);
    this.tone(260, 520, 0.12, 'triangle', 0.075);
    setTimeout(() => this.tone(520, 659, 0.11, 'sine', 0.06), 60);
  }

  error(): void {
    this.tone(175, 102, 0.15, 'sawtooth', 0.055);
  }

  coin(): void {
    this.tone(987.77, 1318.5, 0.09, 'sine', 0.055);
    setTimeout(() => this.tone(1318.5, 1760, 0.13, 'triangle', 0.048), 55);
  }

  heal(): void {
    if (this.playBuffer('diplomacy', 0.42, undefined, { pitchMin: 1.04, pitchMax: 1.08, wet: 0.25 })) return;
    this.tone(440, 659.25, 0.2, 'sine', 0.05, undefined, 0.25);
    setTimeout(() => this.tone(554.37, 880, 0.26, 'sine', 0.045, undefined, 0.28), 85);
  }

  summon(): void {
    if (this.playBuffer('diplomacy', 0.52, undefined, { pitchMin: 0.97, pitchMax: 1.02, wet: 0.28 })) return;
    this.tone(392, 523.25, 0.15, 'triangle', 0.06, undefined, 0.25);
    setTimeout(() => this.tone(523.25, 659.25, 0.17, 'triangle', 0.055, undefined, 0.25), 80);
    setTimeout(() => this.tone(659.25, 1046.5, 0.3, 'sine', 0.06, undefined, 0.32), 160);
  }

  splash(): void {
    this.playNoise(this.whiteNoise, 1600, 620, 1.4, 'bandpass', 0.16, 0.045, undefined, 0.18);
    this.tone(520, 260, 0.12, 'sine', 0.032, undefined, 0.18);
  }

  bell(): void {
    if (this.playBuffer('bell', 0.62, undefined, { pitchMin: 0.98, pitchMax: 1.02, wet: 0.36 })) return;
    if (!this.enabled || !this.ctx || this.volume <= 0.001) return;
    const now = this.ctx.currentTime;
    const partials: Array<[number, number, number]> = [
      [196, 0.095, 2.3],
      [392, 0.055, 1.85],
      [587.33, 0.038, 1.4],
      [784, 0.02, 1.0],
      [1046.5, 0.012, 0.65],
    ];
    for (const [freq, vol, dur] of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(Math.max(0.0005, vol), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
      osc.connect(g);
      this.connectSpatial(undefined, g, 0.42);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }
  }
}

export const sfx = new SoundEngine();
