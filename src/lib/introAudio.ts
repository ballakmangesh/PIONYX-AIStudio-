/**
 * Pure Web Audio API cinematic ambient soundtrack engine for PIONYX Intro.
 * Zero external MP3 dependencies (never 404s or breaks offline/in Pi Browser).
 * Features warm fifths/ninths ambient pad progression, subtle Pi-gold chime arpeggio,
 * smooth fade-in/out, and automatic volume ducking when Hindi/English voice-over speaks.
 */

const CHORD_PROGRESSION_HZ: number[][] = [
  // Dm9 (D3, A3, E4, F4)
  [146.83, 220.0, 329.63, 349.23],
  // BbMaj7 (Bb2, F3, A3, D4)
  [116.54, 174.61, 220.0, 293.66],
  // FMaj9 (F2, C3, G3, A3)
  [87.31, 130.81, 196.0, 220.0],
  // Csus4 -> C (C3, G3, C4, D4)
  [130.81, 196.0, 261.63, 293.66],
];

const CHIME_NOTES_HZ = [587.33, 659.25, 880.0, 783.99, 523.25, 659.25, 440.0, 587.33];

const BASE_VOLUME = 0.22;
const DUCKED_VOLUME = 0.075;

export class IntroAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private chordTimer: number | null = null;
  private chimeTimer: number | null = null;
  private chordStep = 0;
  private chimeStep = 0;
  private running = false;
  private muted = false;
  private ducked = false;

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.setValueAtTime(1150, this.ctx.currentTime);
      this.filter.Q.setValueAtTime(0.7, this.ctx.currentTime);

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    return true;
  }

  private targetGain(): number {
    if (this.muted || !this.running) return 0.0001;
    return this.ducked ? DUCKED_VOLUME : BASE_VOLUME;
  }

  private rampVolume(seconds = 0.6): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.targetGain(), now, seconds / 3);
  }

  private playChord(): void {
    if (!this.ctx || !this.filter || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = CHORD_PROGRESSION_HZ[this.chordStep % CHORD_PROGRESSION_HZ.length];
    this.chordStep += 1;

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.filter) return;
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();

      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      // Slight gentle detune for warm orchestral pad sheen
      osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);

      const peak = idx === 0 ? 0.24 : 0.12;
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(peak, now + 1.4);
      oscGain.gain.linearRampToValueAtTime(peak * 0.72, now + 4.4);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 6.1);

      osc.connect(oscGain);
      oscGain.connect(this.filter);

      osc.start(now);
      osc.stop(now + 6.2);
    });
  }

  private playChime(): void {
    if (!this.ctx || !this.filter || !this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freq = CHIME_NOTES_HZ[this.chimeStep % CHIME_NOTES_HZ.length];
    this.chimeStep += 1;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    osc.connect(gain);
    gain.connect(this.filter);

    osc.start(now);
    osc.stop(now + 2.2);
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
      this.playChord();
      this.chordTimer = window.setInterval(() => this.playChord(), 5400);
      this.chimeTimer = window.setInterval(() => this.playChime(), 2100);
    }
    this.muted = false;
    this.rampVolume(0.9);
    return true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.rampVolume(0.4);
  }

  public setVoiceDucking(ducked: boolean): void {
    this.ducked = ducked;
    this.rampVolume(0.35);
  }

  public pause(): void {
    if (!this.ctx) return;
    this.rampVolume(0.3);
    if (this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => undefined);
    }
  }

  public resume(): void {
    if (!this.ctx || this.muted || !this.running) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => this.rampVolume(0.45)).catch(() => undefined);
    }
  }

  public stop(): void {
    this.running = false;
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => undefined);
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
      this.masterGain = null;
      this.filter = null;
    }
  }
}
