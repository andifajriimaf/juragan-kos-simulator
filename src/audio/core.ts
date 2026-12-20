const AUDIO_PREF_KEY = 'juragan_kos_audio_v1';

export interface AudioSettings {
  muted: boolean;
  master: number; // 0..1
  sfx: number; // 0..1
  bgm: number; // 0..1
  ambience?: number; // 0..1 suara lingkungan (jangkrik, burung, hujan, lalu lintas)
}

export type FootstepSurface = 'tile' | 'road' | 'grass';

export type AudioBus = 'sfx' | 'bgm' | 'ambience';

/** Web Audio graph (master, limiter, BGM/ambience buses), persisted volume settings, and synth primitives. */
export class AudioCore {
  ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private bgmBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmDucked = false;

  public settings: AudioSettings = {
    muted: false,
    master: 0.8,
    sfx: 0.85,
    bgm: 0.45,
    ambience: 0.6,
  };

  constructor() {
    try {
      const raw = localStorage.getItem(AUDIO_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioSettings>;
        this.settings = { ...this.settings, ...parsed };
      }
    } catch {
      // ignore
    }
  }

  updateSettings(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && !this.masterGain) {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = 1.0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      master.connect(comp);
      comp.connect(ctx.destination);

      const bgmBus = ctx.createGain();
      bgmBus.gain.value = this.bgmDucked ? 0.5 : 1.0;
      bgmBus.connect(master);

      const ambBus = ctx.createGain();
      ambBus.gain.value = 1.0;
      ambBus.connect(master);

      this.masterGain = master;
      this.limiter = comp;
      this.bgmBus = bgmBus;
      this.ambienceBus = ambBus;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Smoothly duck BGM by ~6 dB while dialogs, phone, or modals are open */
  setDucking(ducked: boolean) {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    if (this.ctx && this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(ducked ? 0.5 : 1.0, this.ctx.currentTime, 0.12);
    }
  }

  getDestNode(bus: AudioBus): AudioNode | null {
    if (!this.ctx) return null;
    if (bus === 'bgm') return this.bgmBus ?? this.masterGain ?? this.ctx.destination;
    if (bus === 'ambience') return this.ambienceBus ?? this.masterGain ?? this.ctx.destination;
    return this.masterGain ?? this.ctx.destination;
  }

  effectiveAmbienceVol(base: number): number {
    if (this.settings.muted) return 0;
    // Suara lingkungan punya slider sendiri; kalau belum tersimpan (save lama),
    // pakai gabungan sfx/bgm supaya perilaku lama tetap sama.
    const amb = typeof this.settings.ambience === 'number' ? this.settings.ambience : Math.max(this.settings.sfx * 0.72, this.settings.bgm);
    return base * this.settings.master * amb;
  }

  getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-ish noise (smoother than harsh white noise)
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14;
    }
    this.noiseBuf = buf;
    return buf;
  }

  private effectiveSfxVol(base: number): number {
    if (this.settings.muted) return 0;
    return base * this.settings.master * this.settings.sfx;
  }

  private effectiveBgmVol(base: number): number {
    if (this.settings.muted) return 0;
    return base * this.settings.master * this.settings.bgm;
  }

  tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    slideTo?: number,
    isBgm = false,
    filterHz?: number,
    busOverride?: AudioBus,
    pan?: number
  ) {
    const bus: AudioBus = busOverride ?? (isBgm ? 'bgm' : 'sfx');
    const vol =
      bus === 'bgm'
        ? this.effectiveBgmVol(volume)
        : bus === 'ambience'
        ? this.effectiveAmbienceVol(volume)
        : this.effectiveSfxVol(volume);
    if (vol <= 0.001) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    // Humanize repeated SFX (clicks, cash, knocks) with tiny pitch/volume jitter so they
    // don't sound robotic; BGM notes stay exact because melody pitch matters there.
    const humanized = bus === 'sfx';
    const freqJitter = humanized ? 1 + (Math.random() - 0.5) * 0.05 : 1;
    const volJitter = humanized ? 0.92 + Math.random() * 0.16 : 1;
    osc.type = type;
    osc.frequency.setValueAtTime(freq * freqJitter, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo * freqJitter), now + duration);
    }
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol * volJitter, now + (bus === 'bgm' ? 0.05 : 0.01));
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    if (filterHz) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterHz, now);
      osc.connect(flt);
      flt.connect(gain);
    } else {
      osc.connect(gain);
    }
    const dest = this.getDestNode(bus)!;
    if (typeof pan === 'number' && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      gain.connect(dest);
    }
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  noiseBurst(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freq: number,
    q = 1.2,
    delay = 0,
    isBgm = false,
    busOverride?: AudioBus,
    pan?: number
  ) {
    const bus: AudioBus = busOverride ?? (isBgm ? 'bgm' : 'sfx');
    const vol =
      bus === 'bgm'
        ? this.effectiveBgmVol(volume)
        : bus === 'ambience'
        ? this.effectiveAmbienceVol(volume)
        : this.effectiveSfxVol(volume);
    if (vol <= 0.001) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    flt.Q.setValueAtTime(q, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    src.connect(flt);
    flt.connect(gain);
    const dest = this.getDestNode(bus)!;
    if (typeof pan === 'number' && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      gain.connect(dest);
    }
    src.start(now, Math.random() * 0.8);
    src.stop(now + duration + 0.03);
  }

  /** Close the AudioContext and drop every node that belonged to it. */
  dispose() {
    if (this.ctx) {
      if (this.ctx.state !== 'closed') this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    // Semua node di bawah milik AudioContext yang baru ditutup. Kalau dibiarkan,
    // ensure() tidak menyusun graph baru (cek `!this.masterGain`) sehingga setiap
    // SFX menyambung ke node dari context mati → semua suara hilang permanen.
    this.masterGain = null;
    this.limiter = null;
    this.bgmBus = null;
    this.ambienceBus = null;
    this.noiseBuf = null;
  }
}
