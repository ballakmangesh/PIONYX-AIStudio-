import type { IntroSfxCueType } from '../data/introTimeline';

/**
 * Pure Web Audio API 30-second Cinematic Orchestral Soundtrack & SFX Engine for PIONYX.
 * 100% procedural synthesis (zero copyrighted audio, zero external MP3 404s).
 * Features:
 * - Warm symphonic string pad progression (Dm9 -> BbMaj7 -> FMaj9 -> Csus4 -> Heroic D Major)
 * - Deep cinematic brass/sub-bass swell
 * - Golden celestial harp/chime arpeggios
 * - Synchronized movie trailer SFX: ignite boom, orbital whoosh, metallic logo impact, finale swell
 * - Live music volume slider (0..1), mute/unmute, and smooth voice-over ducking
 */

const ORCHESTRAL_CHORDS_HZ: number[][] = [
  // Act I: Mysterious Dm9
  [73.42, 146.83, 220.0, 329.63, 349.23],
  // Act IIa: Expansive BbMaj7
  [58.27, 116.54, 174.61, 220.0, 293.66],
  // Act IIb: Hopeful FMaj9
  [87.31, 130.81, 174.61, 261.63, 329.63],
  // Act IIIa: Building Csus4 -> C
  [65.41, 130.81, 196.0, 261.63, 293.66],
  // Act IIIb / IV: Heroic D Major 9 Climax
  [73.42, 146.83, 220.0, 293.66, 369.99, 440.0],
];

const HARP_ARPEGGIO_HZ = [
  587.33, 659.25, 880.0, 739.99, 523.25, 659.25, 440.0, 587.33, 880.0, 1174.66,
];

const MAX_OUTPUT_GAIN = 0.34;
const DUCK_MULTIPLIER = 0.34;

export class IntroAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private warmFilter: BiquadFilterNode | null = null;
  private chordTimer: number | null = null;
  private harpTimer: number | null = null;
  private timpaniTimer: number | null = null;
  private chordStep = 0;
  private harpStep = 0;
  private running = false;
  private muted = false;
  private ducked = false;
  private volume = 0.72;

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const now = this.ctx.currentTime;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, now);
      this.masterGain.connect(this.ctx.destination);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.setValueAtTime(1.0, now);

      this.warmFilter = this.ctx.createBiquadFilter();
      this.warmFilter.type = 'lowpass';
      this.warmFilter.frequency.setValueAtTime(1350, now);
      this.warmFilter.Q.setValueAtTime(0.85, now);

      this.musicBus.connect(this.warmFilter);
      this.warmFilter.connect(this.masterGain);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.setValueAtTime(0.95, now);
      this.sfxBus.connect(this.masterGain);
    }
    return true;
  }

  private computeTargetGain(): number {
    if (this.muted || !this.running) return 0.0001;
    const scaled = Math.max(0, Math.min(1, this.volume)) * MAX_OUTPUT_GAIN;
    return Math.max(0.0001, scaled * (this.ducked ? DUCK_MULTIPLIER : 1.0));
  }

  private rampMaster(seconds = 0.45): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.computeTargetGain(), now, Math.max(0.05, seconds / 3));
  }

  private playOrchestralChord(): void {
    if (!this.ctx || !this.musicBus || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = ORCHESTRAL_CHORDS_HZ[this.chordStep % ORCHESTRAL_CHORDS_HZ.length];
    this.chordStep += 1;

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.musicBus) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      // Deep sub-bass sine on lowest voice, warm sawtooth/triangle strings on upper voices
      if (idx === 0) {
        osc.type = 'sine';
      } else if (idx <= 2) {
        osc.type = 'sawtooth';
      } else {
        osc.type = 'triangle';
      }

      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2.2) * 5.2, now);

      const peak = idx === 0 ? 0.28 : idx <= 2 ? 0.075 : 0.095;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 1.5);
      gain.gain.linearRampToValueAtTime(peak * 0.8, now + 4.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 6.4);

      osc.connect(gain);
      gain.connect(this.musicBus);

      osc.start(now);
      osc.stop(now + 6.5);
    });
  }

  private playHarpNote(): void {
    if (!this.ctx || !this.musicBus || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freq = HARP_ARPEGGIO_HZ[this.harpStep % HARP_ARPEGGIO_HZ.length];
    this.harpStep += 1;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);

    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 2.1);
  }

  private playSoftTimpaniPulse(): void {
    if (!this.ctx || !this.musicBus || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.35);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playSfx(type: IntroSfxCueType): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (type === 'ignite') {
      // Deep sub-drop + golden crystalline shimmer
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 1.4);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.32, now + 0.05);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
      sub.connect(subGain);
      subGain.connect(this.sfxBus);
      sub.start(now);
      sub.stop(now + 1.8);

      const chime = this.ctx.createOscillator();
      const chimeGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(587.33, now + 0.15);
      chime.frequency.exponentialRampToValueAtTime(1174.66, now + 1.5);
      chimeGain.gain.setValueAtTime(0.0001, now + 0.15);
      chimeGain.gain.linearRampToValueAtTime(0.12, now + 0.35);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.0);
      chime.connect(chimeGain);
      chimeGain.connect(this.sfxBus);
      chime.start(now + 0.15);
      chime.stop(now + 2.1);
      return;
    }

    if (type === 'whoosh') {
      // Filtered noise cinematic sweep
      const bufferSize = Math.floor(this.ctx.sampleRate * 1.1);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * 0.55;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(1800, now + 0.55);
      filter.frequency.exponentialRampToValueAtTime(300, now + 1.05);
      filter.Q.setValueAtTime(1.8, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus);
      noise.start(now);
      noise.stop(now + 1.1);
      return;
    }

    if (type === 'impact' || type === 'finale_swell') {
      // Trailer low boom + majestic golden fifth resonance
      const boom = this.ctx.createOscillator();
      const boomGain = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(type === 'impact' ? 130 : 98, now);
      boom.frequency.exponentialRampToValueAtTime(32, now + 1.5);
      boomGain.gain.setValueAtTime(0.0001, now);
      boomGain.gain.linearRampToValueAtTime(0.38, now + 0.03);
      boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      boom.connect(boomGain);
      boomGain.connect(this.sfxBus);
      boom.start(now);
      boom.stop(now + 1.9);

      const chordFreqs = type === 'impact' ? [587.33, 880.0, 1174.66] : [440.0, 659.25, 880.0, 1174.66];
      chordFreqs.forEach((f, idx) => {
        if (!this.ctx || !this.sfxBus) return;
        const bell = this.ctx.createOscillator();
        const bellGain = this.ctx.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(f, now + idx * 0.04);
        bellGain.gain.setValueAtTime(0.0001, now + idx * 0.04);
        bellGain.gain.linearRampToValueAtTime(0.11 / (idx + 1), now + idx * 0.04 + 0.06);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
        bell.connect(bellGain);
        bellGain.connect(this.sfxBus);
        bell.start(now + idx * 0.04);
        bell.stop(now + 2.9);
      });
    }
  }

  public async start(): Promise<boolean> {
    if (!this.ensureContext() || !this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (this.ctx.state !== 'running') {
        return false;
      }
    } catch {
      return false;
    }

    if (!this.running) {
      this.running = true;
      this.chordStep = 0;
      this.harpStep = 0;
      this.playOrchestralChord();
      this.chordTimer = window.setInterval(() => this.playOrchestralChord(), 5600);
      this.harpTimer = window.setInterval(() => this.playHarpNote(), 1650);
      this.timpaniTimer = window.setInterval(() => this.playSoftTimpaniPulse(), 2800);
    }
    this.rampMaster(0.75);
    return true;
  }

  public resetProgression(): void {
    this.chordStep = 0;
    this.harpStep = 0;
    if (this.running && this.ctx?.state === 'running') {
      this.playOrchestralChord();
    }
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    this.rampMaster(0.2);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.rampMaster(0.25);
  }

  public setVoiceDucking(ducked: boolean): void {
    this.ducked = ducked;
    this.rampMaster(0.3);
  }

  public pause(): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => undefined);
    }
  }

  public resume(): void {
    if (!this.ctx || !this.running) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.rampMaster(0.35)).catch(() => undefined);
    }
  }

  public stop(): void {
    this.running = false;
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.harpTimer !== null) {
      window.clearInterval(this.harpTimer);
      this.harpTimer = null;
    }
    if (this.timpaniTimer !== null) {
      window.clearInterval(this.timpaniTimer);
      this.timpaniTimer = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => undefined);
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.musicBus = null;
      this.sfxBus = null;
      this.warmFilter = null;
    }
  }
}
