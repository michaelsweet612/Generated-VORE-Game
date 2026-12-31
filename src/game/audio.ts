import { SimEvent } from './types';

export class WoodlandAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
  }

  public playEvent(ev: SimEvent): void {
    if (this.muted) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    switch (ev.type) {
      case 'step':
        this.tone(170 * jitter, 110 * jitter, 0.045, 'triangle', 0.04, now);
        break;

      case 'dash':
        this.noiseBurst(0.14, 700, 2200, 0.12, now);
        this.tone(280 * jitter, 540 * jitter, 0.12, 'sine', 0.09, now);
        break;

      case 'pickup':
        this.tone(587.33 * jitter, 659.25 * jitter, 0.09, 'triangle', 0.14, now);
        this.tone(880 * jitter, 1174.66 * jitter, 0.16, 'sine', 0.13, now + 0.065);
        break;

      case 'heal':
        this.tone(523.25, 523.25, 0.09, 'sine', 0.12, now);
        this.tone(659.25, 659.25, 0.09, 'sine', 0.12, now + 0.08);
        this.tone(783.99, 1046.5, 0.22, 'triangle', 0.14, now + 0.16);
        break;

      case 'dragon_telegraph_lunge':
        this.tone(145, 225, 0.34, 'sawtooth', 0.09, now);
        this.tone(110, 160, 0.32, 'triangle', 0.1, now + 0.04);
        break;

      case 'dragon_chomp':
        // Playful heavy snapping jaw
        this.tone(210, 68, 0.14, 'sawtooth', 0.16, now);
        this.noiseBurst(0.09, 260, 1100, 0.16, now + 0.02);
        break;

      case 'dragon_swallow':
        // Comical cartoon gulp pitch sweep
        this.tone(290, 96, 0.2, 'sine', 0.18, now);
        this.tone(180, 68, 0.22, 'triangle', 0.14, now + 0.11);
        break;

      case 'punch':
        // Snappy cartoon bop thump
        this.tone(230 * jitter, 82 * jitter, 0.09, 'triangle', 0.18, now);
        this.noiseBurst(0.055, 380, 1500, 0.14, now);
        break;

      case 'kick':
        // Punchy cartoon whack + playful spring
        this.tone(320 * jitter, 110 * jitter, 0.11, 'sawtooth', 0.15, now);
        this.tone(165 * jitter, 340 * jitter, 0.09, 'sine', 0.11, now + 0.02);
        this.noiseBurst(0.06, 500, 1900, 0.14, now);
        break;

      case 'digest_tick':
        // Soft cartoonish tummy rumble
        this.tone(118 * jitter, 72 * jitter, 0.18, 'sine', 0.09, now);
        this.tone(92 * jitter, 64 * jitter, 0.16, 'triangle', 0.06, now + 0.04);
        break;

      case 'escape_pop':
        // Cheerful cork pop + breakout chime
        this.tone(190, 720, 0.13, 'sine', 0.18, now);
        this.noiseBurst(0.08, 700, 2400, 0.16, now + 0.02);
        this.tone(523.25, 523.25, 0.09, 'triangle', 0.13, now + 0.08);
        this.tone(659.25, 659.25, 0.09, 'triangle', 0.13, now + 0.15);
        this.tone(880, 1046.5, 0.2, 'triangle', 0.14, now + 0.22);
        break;

      case 'dragon_telegraph_swoop':
        this.tone(240, 480, 0.35, 'sine', 0.09, now);
        this.noiseBurst(0.28, 350, 950, 0.1, now);
        break;

      case 'dragon_slam':
        this.tone(130, 42, 0.26, 'triangle', 0.22, now);
        this.noiseBurst(0.22, 120, 680, 0.18, now);
        break;

      case 'dragon_puff':
        this.tone(260, 140, 0.15, 'sawtooth', 0.1, now);
        this.noiseBurst(0.16, 400, 1500, 0.12, now);
        break;

      case 'hurt':
        // Cartoonish boing + bonk
        this.tone(360, 130, 0.18, 'sawtooth', 0.16, now);
        this.tone(190, 310, 0.16, 'sine', 0.12, now + 0.07);
        break;

      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.tone(n, n * 1.01, idx === 3 ? 0.42 : 0.14, 'triangle', 0.15, now + idx * 0.11);
        });
        break;
      }

      case 'defeat': {
        const notes = [349.23, 311.13, 277.18, 220.0];
        notes.forEach((n, idx) => {
          this.tone(n, n * 0.96, idx === 3 ? 0.38 : 0.15, 'sawtooth', 0.1, now + idx * 0.13);
        });
        break;
      }
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    startTime: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    duration: number,
    lowFreq: number,
    highFreq: number,
    gainPeak: number,
    startTime: number,
  ): void {
    if (!this.ctx) return;
    const sampleCount = Math.max(128, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((lowFreq + highFreq) * 0.5, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
