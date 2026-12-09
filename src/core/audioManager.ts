export type SoundEffect =
  | "footstep" | "jump" | "land" | "bounce"
  | "hammer" | "whip" | "pop" | "hit"
  | "sleep" | "wake" | "happy" | "angry" | "scared"
  | "coin" | "menu"
  | "key_clack" | "crunch" | "shutter" | "cmd_beep" | "draw";

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<SoundEffect, number>();
  private activeVoices = 0;
  private isShutdown = false;

  public volume = 0.45;
  public muted = false;
  public enabled = true;
  public typingSoundEnabled = false;

  public syncMuteState(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted || !this.enabled || this.isShutdown ? 0 : Math.max(0, Math.min(1, this.volume));
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.01);
      if (target === 0 && this.ctx.state === "running") {
        void this.ctx.suspend().catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }

  public shutdown(): void {
    this.isShutdown = true;
    this.muted = true;
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      } catch { /* ignore */ }
    }
    if (this.ctx) {
      const old = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      this.activeVoices = 0;
      void old.close().catch(() => {});
    }
  }

  public resumeAfterSleep(): void {
    this.isShutdown = false;
    this.syncMuteState();
  }

  private getCtx(): AudioContext | null {
    if (this.isShutdown || this.muted || !this.enabled || this.volume <= 0.01) return null;
    if (this.activeVoices >= 4) return null; // Never pile up voices / distort WebView2 audio

    if (!this.ctx || this.ctx.state === "closed") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = null;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.12);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = i % 3 === 0 ? Math.random() * 2 - 1 : data[Math.max(0, i - 1)];
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private playNoiseBurst(ctx: AudioContext, start: number, dur: number, freq: number, q: number, relVol: number): void {
    if (!this.noiseBuffer || !this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(relVol, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try { src.disconnect(); filter.disconnect(); gain.disconnect(); } catch { /* ignore */ }
    };
    src.start(start);
    src.stop(start + dur + 0.01);
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    start: number,
    dur: number,
    relVol: number,
    setup: (osc: OscillatorNode, gain: GainNode, t: number) => void
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    gain.gain.setValueAtTime(relVol, start);
    osc.connect(gain);
    gain.connect(this.masterGain);

    setup(osc, gain, start);

    this.activeVoices++;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try { osc.disconnect(); gain.disconnect(); } catch { /* ignore */ }
    };
    osc.start(start);
    osc.stop(start + dur);
  }

  public play(sfx: SoundEffect, cooldownMs = 85): void {
    if (sfx === "key_clack" && !this.typingSoundEnabled) return;

    const now = performance.now();
    if (now - (this.lastPlayed.get(sfx) ?? 0) < cooldownMs) return;
    this.lastPlayed.set(sfx, now);

    const ctx = this.getCtx();
    if (!ctx) return;

    const t = ctx.currentTime;

    switch (sfx) {
      case "key_clack": {
        const pitch = 900 + Math.random() * 480;
        this.playNoiseBurst(ctx, t, 0.014, pitch * 2.1, 3.0, 0.065);
        break;
      }
      case "crunch":
        this.playNoiseBurst(ctx, t, 0.038, 1300 + Math.random() * 240, 1.8, 0.20);
        this.playNoiseBurst(ctx, t + 0.052, 0.044, 960 + Math.random() * 200, 2.0, 0.16);
        break;
      case "shutter":
        this.playNoiseBurst(ctx, t, 0.04, 2300, 1.4, 0.18);
        this.playTone(ctx, "square", t, 0.09, 0.12, (o, g) => {
          o.frequency.setValueAtTime(760, t);
          o.frequency.setValueAtTime(1120, t + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        });
        break;
      case "jump":
        this.playTone(ctx, "square", t, 0.12, 0.20, (o, g) => {
          o.frequency.setValueAtTime(240, t);
          o.frequency.exponentialRampToValueAtTime(590, t + 0.11);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.115);
        });
        break;
      case "hammer":
        this.playTone(ctx, "sawtooth", t, 0.19, 0.32, (o, g) => {
          o.frequency.setValueAtTime(195, t);
          o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.185);
        });
        break;
      case "whip":
        this.playTone(ctx, "sawtooth", t, 0.10, 0.20, (o, g) => {
          o.frequency.setValueAtTime(980, t);
          o.frequency.exponentialRampToValueAtTime(170, t + 0.09);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        });
        break;
      case "pop":
        this.playTone(ctx, "triangle", t, 0.07, 0.20, (o, g) => {
          o.frequency.setValueAtTime(340, t);
          o.frequency.exponentialRampToValueAtTime(860, t + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
        });
        break;
      case "happy":
      case "coin":
        this.playTone(ctx, "square", t, 0.17, 0.18, (o, g) => {
          o.frequency.setValueAtTime(587, t);
          o.frequency.setValueAtTime(880, t + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.165);
        });
        break;
      case "cmd_beep":
        this.playTone(ctx, "square", t, 0.10, 0.11, (o, g) => {
          o.frequency.setValueAtTime(520, t);
          o.frequency.setValueAtTime(780, t + 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        });
        break;
      case "draw":
        this.playTone(ctx, "triangle", t, 0.06, 0.11, (o, g) => {
          o.frequency.setValueAtTime(460, t);
          o.frequency.exponentialRampToValueAtTime(640, t + 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        });
        break;
      case "angry":
      case "hit":
        this.playTone(ctx, "sawtooth", t, 0.15, 0.20, (o, g) => {
          o.frequency.setValueAtTime(170, t);
          o.frequency.linearRampToValueAtTime(110, t + 0.14);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.145);
        });
        break;
      case "scared":
        this.playTone(ctx, "square", t, 0.14, 0.18, (o, g) => {
          o.frequency.setValueAtTime(520, t);
          o.frequency.exponentialRampToValueAtTime(220, t + 0.13);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.135);
        });
        break;
      case "sleep":
        this.playTone(ctx, "sine", t, 0.36, 0.18, (o, g) => {
          o.frequency.setValueAtTime(330, t);
          o.frequency.exponentialRampToValueAtTime(196, t + 0.34);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        });
        break;
      case "wake":
        this.playTone(ctx, "triangle", t, 0.30, 0.20, (o, g) => {
          o.frequency.setValueAtTime(262, t);
          o.frequency.setValueAtTime(392, t + 0.09);
          o.frequency.setValueAtTime(523, t + 0.18);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.29);
        });
        break;
      case "menu":
        this.playTone(ctx, "square", t, 0.045, 0.14, (o, g) => {
          o.frequency.setValueAtTime(660, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        });
        break;
      default:
        this.playTone(ctx, "triangle", t, 0.06, 0.16, (o, g) => {
          o.frequency.setValueAtTime(sfx === "bounce" ? 260 : sfx === "land" ? 130 : 210, t);
          o.frequency.exponentialRampToValueAtTime(70, t + 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        });
        break;
    }
  }
}
