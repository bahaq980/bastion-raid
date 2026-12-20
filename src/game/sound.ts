import type { BattleEventKind } from './types';

export type MusicMode = 'menu' | 'raid';

const MENU_CHORDS = [
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [116.54, 146.83, 174.61, 220.0], // Bbmaj7
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
  [110.0, 130.81, 164.81, 196.0],  // Am7
];

const RAID_BASS_NOTES = [
  73.42, 73.42, 87.31, 73.42, 73.42, 110.0, 87.31, 73.42, // D
  58.27, 58.27, 73.42, 58.27, 58.27, 87.31, 73.42, 58.27, // Bb
  87.31, 87.31, 110.0, 87.31, 87.31, 130.81, 110.0, 87.31, // F
  65.41, 65.41, 82.41, 65.41, 65.41, 98.0, 82.41, 65.41,   // C
];

const RAID_ARP = [
  293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 293.66, 261.63,
  233.08, 293.66, 349.23, 440.0, 349.23, 293.66, 233.08, 220.0,
  349.23, 440.0, 523.25, 659.25, 523.25, 440.0, 349.23, 329.63,
  261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 261.63, 220.0,
];

class SoundManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private stepIndex = 0;
  private musicMode: MusicMode = 'menu';

  public enabled = true;
  public musicEnabled = true;

  private resumePromise: Promise<void> | null = null;

  public isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  private ensureContext(forMusic = false): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (forMusic ? !this.musicEnabled : !this.enabled) return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (!this.ctx) return null;

    if (this.ctx.state === 'suspended' && !this.resumePromise) {
      this.resumePromise = this.ctx
        .resume()
        .then(() => {
          this.resumePromise = null;
          if (this.musicEnabled && this.timerId === null) {
            this.scheduleNextTick();
          }
        })
        .catch(() => {
          this.resumePromise = null;
        });
    }

    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.ctx.destination);
    }

    if (!this.noiseBuffer) {
      const len = Math.floor(this.ctx.sampleRate * 0.12);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  public unlockAndStartMusic(): void {
    if (!this.musicEnabled) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.musicEnabled && this.timerId === null) {
          this.scheduleNextTick();
        }
      });
    } else if (this.timerId === null) {
      this.scheduleNextTick();
    }
  }

  public setMusicMode(mode: MusicMode): void {
    if (this.musicMode === mode) return;
    this.musicMode = mode;
    this.stepIndex = 0;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
      if (this.musicEnabled) {
        this.scheduleNextTick();
      }
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      if (this.timerId !== null) {
        window.clearInterval(this.timerId);
        this.timerId = null;
      }
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
    } else {
      const ctx = this.ensureContext(true);
      if (ctx && this.musicGain) {
        this.musicGain.gain.setTargetAtTime(0.28, ctx.currentTime, 0.08);
      }
      this.unlockAndStartMusic();
    }
  }

  private scheduleNextTick(): void {
    const intervalMs = this.musicMode === 'raid' ? 120 : 162; // ~125 BPM raid / ~92 BPM ambient
    this.playMusicStep();
    this.timerId = window.setInterval(() => {
      if (!this.musicEnabled) return;
      this.playMusicStep();
    }, intervalMs);
  }

  private playMusicStep(): void {
    const ctx = this.ensureContext(true);
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (this.musicMode === 'menu') {
      const chordIdx = Math.floor(this.stepIndex / 8) % MENU_CHORDS.length;
      const chord = MENU_CHORDS[chordIdx];
      const localStep = this.stepIndex % 8;

      // Warm deep pad on beat 1 of each bar
      if (localStep === 0) {
        for (const freq of chord.slice(0, 3)) {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(760, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.2, now + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, now + 1.28);
          osc.connect(filter);
          filter.connect(g);
          g.connect(this.musicGain);
          osc.start(now);
          osc.stop(now + 1.32);
        }
      }

      // Soft pulsing bass note on beats 1 and 5
      if (localStep === 0 || localStep === 4) {
        const bass = ctx.createOscillator();
        const bf = ctx.createBiquadFilter();
        const bg = ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(chord[0] * 0.5, now);
        bf.type = 'lowpass';
        bf.frequency.setValueAtTime(360, now);
        bg.gain.setValueAtTime(0.001, now);
        bg.gain.linearRampToValueAtTime(0.24, now + 0.03);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        bass.connect(bf);
        bf.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.56);
      }

      // Soft sparkling synthwave pluck
      if (localStep % 2 === 0 || localStep === 5 || localStep === 7) {
        const arpNote = chord[localStep % chord.length] * (localStep >= 4 ? 2 : 1);
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(arpNote, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1900, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } else {
      // Driving tactical combat soundtrack
      const step = this.stepIndex % 32;

      // Kick drum on quarter notes
      if (step % 4 === 0) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(135, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.11);
        kg.gain.setValueAtTime(0.45, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        kick.connect(kg);
        kg.connect(this.musicGain);
        kick.start(now);
        kick.stop(now + 0.15);
      }

      // Crisp hi-hat on off-beats
      if (this.noiseBuffer && step % 2 === 1) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6500, now);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(step % 4 === 2 ? 0.08 : 0.05, now);
        hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        src.connect(hp);
        hp.connect(hg);
        hg.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.05);
      }

      // Driving saw bassline
      const bassFreq = RAID_BASS_NOTES[step];
      const bass = ctx.createOscillator();
      const bf = ctx.createBiquadFilter();
      const bg = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassFreq, now);
      bf.type = 'lowpass';
      bf.frequency.setValueAtTime(step % 4 === 0 ? 520 : 340, now);
      bg.gain.setValueAtTime(0.14, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      bass.connect(bf);
      bf.connect(bg);
      bg.connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 0.115);

      // Energetic synth arpeggio motif
      const arpFreq = RAID_ARP[step];
      const arp = ctx.createOscillator();
      const af = ctx.createBiquadFilter();
      const ag = ctx.createGain();
      arp.type = 'triangle';
      arp.frequency.setValueAtTime(arpFreq, now);
      af.type = 'lowpass';
      af.frequency.setValueAtTime(1800, now);
      ag.gain.setValueAtTime(0.075, now);
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
      arp.connect(af);
      af.connect(ag);
      ag.connect(this.musicGain);
      arp.start(now);
      arp.stop(now + 0.11);
    }

    this.stepIndex = (this.stepIndex + 1) % 32;
  }

  public play(kind: BattleEventKind): void {
    const ctx = this.ensureContext(false);
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'shoot') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (kind === 'laser') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (kind === 'mortar') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (kind === 'explosion') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === 'emp') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.32);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (kind === 'smoke') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.linearRampToValueAtTime(180, now + 0.22);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (kind === 'power_down') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (kind === 'victory') {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, now + i * 0.09);
        g.gain.setValueAtTime(0.001, now + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.1, now + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now + i * 0.09);
        o.stop(now + i * 0.09 + 0.36);
      });
      osc.disconnect();
      gain.disconnect();
    }
  }
}

export const sound = new SoundManager();
