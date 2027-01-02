export const AUDIO_PREF_KEY = 'juragan_kos_audio_v1';

export interface AudioSettings {
  muted: boolean;
  master: number; // 0..1
  sfx: number; // 0..1
  bgm: number; // 0..1
  ambience?: number; // 0..1 suara lingkungan (jangkrik, burung, hujan, lalu lintas)
}

const DEFAULT_AUDIO_SETTINGS: Readonly<AudioSettings> = {
  muted: false,
  master: 0.8,
  sfx: 0.85,
  bgm: 0.45,
  ambience: 0.45,
};

function clampAudioVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Validasi preferensi audio dari localStorage/patch: nilai rusak (string, null,
 * NaN, atau di luar 0..1) jatuh ke `defaults` supaya volume tidak pernah NaN.
 */
export function sanitizeAudioSettings(
  raw: unknown,
  defaults: Readonly<AudioSettings> = DEFAULT_AUDIO_SETTINGS
): AudioSettings {
  const base: AudioSettings = {
    muted: typeof defaults.muted === 'boolean' ? defaults.muted : false,
    master: clampAudioVolume(defaults.master, DEFAULT_AUDIO_SETTINGS.master),
    sfx: clampAudioVolume(defaults.sfx, DEFAULT_AUDIO_SETTINGS.sfx),
    bgm: clampAudioVolume(defaults.bgm, DEFAULT_AUDIO_SETTINGS.bgm),
    ambience: clampAudioVolume(defaults.ambience, DEFAULT_AUDIO_SETTINGS.ambience ?? 0.45),
  };
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Partial<Record<keyof AudioSettings, unknown>>;
  return {
    muted: typeof src.muted === 'boolean' ? src.muted : base.muted,
    master: clampAudioVolume(src.master, base.master),
    sfx: clampAudioVolume(src.sfx, base.sfx),
    bgm: clampAudioVolume(src.bgm, base.bgm),
    ambience: clampAudioVolume(src.ambience, base.ambience ?? 0.45),
  };
}

export type FootstepSurface = 'tile' | 'road' | 'grass';

export type AudioBus = 'sfx' | 'bgm' | 'ambience';
export type AudioBackgroundSource = 'native' | 'document';

/** Web Audio graph (master, limiter, warm BGM/SFX reverb sends, ambience bus), persisted settings, and synth primitives. */
export class AudioCore {
  ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private bgmBus: GainNode | null = null;
  private bgmWarmFilter: BiquadFilterNode | null = null;
  private bgmSendBus: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private fxNodes: AudioNode[] = [];
  private noiseBuf: AudioBuffer | null = null;
  private bgmDucked = false;
  private zoneCrossfadeDucked = false;
  private zoneCrossfadeTimer: ReturnType<typeof setTimeout> | null = null;
  private resumeBound = false;
  private needsTouchResume = false;
  private resumeAbort: AbortController | null = null;
  private nativeBackgrounded = false;
  private documentBackgrounded = false;
  private suspendingContext: AudioContext | null = null;
  public gamePaused = false;

  public settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  constructor() {
    try {
      const raw = localStorage.getItem(AUDIO_PREF_KEY);
      if (raw) {
        this.settings = sanitizeAudioSettings(JSON.parse(raw), this.settings);
      }
    } catch {
      // ignore
    }
  }

  updateSettings(patch: Partial<AudioSettings>) {
    this.settings = sanitizeAudioSettings(patch, this.settings);
    try {
      localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.syncBusGains();
  }

  /** Smoothly ramp master gain on mute/unmute to avoid audio clicks/pops. */
  private syncBusGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.settings.muted ? 0.0001 : 1.0;
    this.masterGain.gain.setTargetAtTime(target, now, 0.035);
  }

  /** Explicit native background, hidden document and game pause are independent blockers. */
  get playbackBlocked(): boolean {
    return this.gamePaused || this.nativeBackgrounded || this.documentBackgrounded ||
      (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden'));
  }

  ensure(): AudioContext | null {
    // Do not queue SFX on a suspended clock or allocate an audio graph while blocked.
    if (typeof window === 'undefined' || this.playbackBlocked) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && !this.masterGain) {
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0.0001 : 1.0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      master.connect(comp);
      comp.connect(ctx.destination);

      // BGM bus with gentle warm low-pass smoothing so synth tones never sound harsh/8-bit
      const bgmBus = ctx.createGain();
      bgmBus.gain.value = (this.bgmDucked || this.zoneCrossfadeDucked) ? 0.45 : 1.0;
      const bgmWarm = ctx.createBiquadFilter();
      bgmWarm.type = 'lowpass';
      bgmWarm.frequency.value = 3600;
      bgmWarm.Q.value = 0.5;
      bgmBus.connect(bgmWarm);
      bgmWarm.connect(master);

      // Shared lightweight stereo delay/reverb send for cozy BGM atmosphere (zero per-note leak)
      const bgmSend = ctx.createGain();
      bgmSend.gain.value = 0.2;
      const fxNodes: AudioNode[] = [bgmSend];
      if (typeof ctx.createDelay === 'function') {
        const delayL = ctx.createDelay(0.6);
        const delayR = ctx.createDelay(0.6);
        delayL.delayTime.value = 0.21;
        delayR.delayTime.value = 0.31;
        const fbL = ctx.createGain();
        const fbR = ctx.createGain();
        fbL.gain.value = 0.22;
        fbR.gain.value = 0.2;
        const dampL = ctx.createBiquadFilter();
        const dampR = ctx.createBiquadFilter();
        dampL.type = 'lowpass';
        dampR.type = 'lowpass';
        dampL.frequency.value = 1750;
        dampR.frequency.value = 1550;

        bgmSend.connect(delayL);
        bgmSend.connect(delayR);
        delayL.connect(dampL);
        delayR.connect(dampR);
        // Gentle cross-feedback for natural room width
        dampL.connect(fbL);
        fbL.connect(delayR);
        dampR.connect(fbR);
        fbR.connect(delayL);

        if (typeof ctx.createStereoPanner === 'function') {
          const panL = ctx.createStereoPanner();
          const panR = ctx.createStereoPanner();
          panL.pan.value = -0.45;
          panR.pan.value = 0.45;
          dampL.connect(panL);
          dampR.connect(panR);
          panL.connect(bgmBus);
          panR.connect(bgmBus);
          fxNodes.push(panL, panR);
        } else {
          dampL.connect(bgmBus);
          dampR.connect(bgmBus);
        }
        fxNodes.push(delayL, delayR, fbL, fbR, dampL, dampR);
      }

      // Subtle short room-air send for melodic/chime SFX (coins, WA pop, fanfares)
      const sfxSend = ctx.createGain();
      sfxSend.gain.value = 0.12;
      fxNodes.push(sfxSend);
      if (typeof ctx.createDelay === 'function') {
        const sfxDelay = ctx.createDelay(0.25);
        sfxDelay.delayTime.value = 0.068;
        const sfxDamp = ctx.createBiquadFilter();
        sfxDamp.type = 'lowpass';
        sfxDamp.frequency.value = 2400;
        sfxSend.connect(sfxDelay);
        sfxDelay.connect(sfxDamp);
        sfxDamp.connect(master);
        fxNodes.push(sfxDelay, sfxDamp);
      }

      const ambBus = ctx.createGain();
      ambBus.gain.value = 1.0;
      ambBus.connect(master);

      this.masterGain = master;
      this.limiter = comp;
      this.bgmBus = bgmBus;
      this.bgmWarmFilter = bgmWarm;
      this.bgmSendBus = bgmSend;
      this.sfxReverbSend = sfxSend;
      this.ambienceBus = ambBus;
      this.fxNodes = fxNodes;
    }
    this.resumeIfNeeded();
    if (this.ctx) this.bindAutoResume();
    return this.ctx;
  }

  /**
   * Tandai tab/aplikasi sedang di background. Selama background, AudioContext tidak
   * boleh dihidupkan lagi walau ada SFX/timer yang memanggil `ensure()` — kalau tidak,
   * bunyi nyasar tetap terdengar padahal pemain sedang keluar dari game.
   */
  setBackgrounded(backgrounded: boolean, source: AudioBackgroundSource = 'native'): void {
    if (source === 'document') this.documentBackgrounded = backgrounded;
    else this.nativeBackgrounded = backgrounded;
  }

  /** Resume AudioContext only when no lifecycle blocker remains. */
  resumeIfNeeded(): void {
    const ctx = this.ctx;
    if (!ctx || this.playbackBlocked || this.suspendingContext === ctx) return;
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      ctx.resume().then(() => {
        // An OS pause may arrive before the asynchronous resume completes.
        if (this.ctx === ctx && this.playbackBlocked) this.suspendIfNeeded();
      }, () => {});
    }
  }

  /** Suspend once; reconcile if foreground arrives before the promise resolves. */
  suspendIfNeeded(): void {
    const ctx = this.ctx;
    if (!ctx || !this.playbackBlocked || this.suspendingContext === ctx) return;
    if (ctx.state !== 'running' && (ctx.state as string) !== 'interrupted') return;
    this.suspendingContext = ctx;
    const clearPending = () => {
      if (this.suspendingContext === ctx) this.suspendingContext = null;
    };
    ctx.suspend().then(() => {
      clearPending();
      if (this.ctx === ctx && !this.playbackBlocked) this.resumeIfNeeded();
    }, clearPending);
  }

  /** Auto-resume listeners for mobile lifecycle (visibilitychange, pageshow, focus, & first touch back). */
  private bindAutoResume(): void {
    if (this.resumeBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.resumeBound = true;
    const ac = new AbortController();
    this.resumeAbort = ac;
    const opts: AddEventListenerOptions = { signal: ac.signal };
    const passiveOpts: AddEventListenerOptions = { passive: true, signal: ac.signal };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.needsTouchResume = true;
        this.suspendIfNeeded();
      } else if (document.visibilityState === 'visible') {
        this.resumeIfNeeded();
      }
    }, opts);

    // Browser visibility/focus does not clear the native lifecycle flag.
    window.addEventListener('pageshow', () => this.resumeIfNeeded(), opts);
    window.addEventListener('focus', () => this.resumeIfNeeded(), opts);

    const onFirstTouchBack = () => {
      if (!this.ctx) return;
      if (this.needsTouchResume || this.ctx.state !== 'running') {
        this.needsTouchResume = false;
        this.resumeIfNeeded();
      }
    };
    window.addEventListener('pointerdown', onFirstTouchBack, passiveOpts);
    window.addEventListener('touchstart', onFirstTouchBack, passiveOpts);
  }

  fadeInMenuMusic(): void {
    if (!this.ctx || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const gain = this.bgmBus.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0.001, now);
    gain.setTargetAtTime(this.bgmDucked || this.zoneCrossfadeDucked ? 0.45 : 1, now, 1.15);
  }

  private applyBgmDuckGain() {
    if (this.ctx && this.bgmBus) {
      const effectiveDucked = this.bgmDucked || this.zoneCrossfadeDucked;
      this.bgmBus.gain.setTargetAtTime(effectiveDucked ? 0.45 : 1.0, this.ctx.currentTime, 0.14);
    }
  }

  /** Smoothly duck BGM by ~6.5 dB while dialogs, phone, or modals are open */
  setDucking(ducked: boolean) {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    this.applyBgmDuckGain();
  }

  /** Independent brief BGM ducking (~0.4s) for zone transitions, unaffected by per-frame setDucking(false). */
  pulseZoneCrossfade(durationMs = 400) {
    this.zoneCrossfadeDucked = true;
    this.applyBgmDuckGain();
    if (this.zoneCrossfadeTimer !== null) {
      clearTimeout(this.zoneCrossfadeTimer);
      this.zoneCrossfadeTimer = null;
    }
    if (typeof setTimeout !== 'undefined') {
      this.zoneCrossfadeTimer = setTimeout(() => {
        this.zoneCrossfadeTimer = null;
        this.zoneCrossfadeDucked = false;
        this.applyBgmDuckGain();
      }, Math.max(50, durationMs));
    }
  }

  /** Adjust BGM warmth filter smoothly when mood shifts (e.g. lo-fi rain vs bright morning). */
  setBgmWarmth(cutoffHz: number) {
    if (!this.ctx || !this.bgmWarmFilter) return;
    const clamped = Math.max(900, Math.min(4800, cutoffHz));
    this.bgmWarmFilter.frequency.setTargetAtTime(clamped, this.ctx.currentTime, 0.35);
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
    const ambRaw = this.settings.ambience;
    const amb =
      typeof ambRaw === 'number' && Number.isFinite(ambRaw)
        ? Math.max(0, Math.min(1, ambRaw))
        : Math.max(this.settings.sfx * 0.72, this.settings.bgm);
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
    pan?: number,
    attackSec?: number,
    sendReverb?: boolean,
    fixedPitch = false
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
    const freqJitter = humanized && !fixedPitch ? 1 + (Math.random() - 0.5) * 0.045 : 1;
    const volJitter = humanized ? 0.93 + Math.random() * 0.14 : 1;
    const safeDur = Math.max(0.02, duration);
    const atk = Math.min(safeDur * 0.45, attackSec ?? (bus === 'bgm' ? 0.032 : 0.008));
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq * freqJitter), now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo * freqJitter), now + safeDur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol * volJitter, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

    let flt: BiquadFilterNode | null = null;
    if (filterHz) {
      flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterHz, now);
      osc.connect(flt);
      flt.connect(gain);
    } else {
      osc.connect(gain);
    }
    const dest = this.getDestNode(bus)!;
    let panner: StereoPannerNode | null = null;
    if (typeof pan === 'number' && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      gain.connect(dest);
    }
    const useReverb = sendReverb ?? bus === 'bgm';
    if (useReverb) {
      const send = bus === 'bgm' ? this.bgmSendBus : bus === 'sfx' ? this.sfxReverbSend : null;
      if (send) gain.connect(send);
    }
    osc.onended = () => {
      osc.disconnect();
      if (flt) flt.disconnect();
      gain.disconnect();
      if (panner) panner.disconnect();
    };
    osc.start(now);
    osc.stop(now + safeDur + 0.04);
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
    pan?: number,
    pulseHz?: number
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
    const safeDur = Math.max(0.015, duration);
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, now);
    flt.Q.setValueAtTime(q, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    if (pulseHz && pulseHz > 0) {
      for (let i = 0; i + 1 <= safeDur * pulseHz; i++) {
        const level = vol * Math.sin(Math.PI * (i + .5) / (safeDur * pulseHz));
        gain.gain.linearRampToValueAtTime(level, now + (i + .32) / pulseHz);
        gain.gain.linearRampToValueAtTime(level * .18, now + (i + .95) / pulseHz);
      }
    } else gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.018, safeDur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
    src.connect(flt);
    flt.connect(gain);
    const dest = this.getDestNode(bus)!;
    let panner: StereoPannerNode | null = null;
    if (typeof pan === 'number' && typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), now);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      gain.connect(dest);
    }
    src.onended = () => {
      src.disconnect();
      flt.disconnect();
      gain.disconnect();
      if (panner) panner.disconnect();
    };
    src.start(now, Math.random() * 0.8);
    src.stop(now + safeDur + 0.03);
  }

  /** Close the AudioContext and drop every node that belonged to it. */
  dispose() {
    this.resumeAbort?.abort();
    this.resumeAbort = null;
    this.resumeBound = false;
    this.needsTouchResume = false;
    this.nativeBackgrounded = false;
    this.documentBackgrounded = false;
    this.gamePaused = false;
    this.suspendingContext = null;
    this.bgmDucked = false;
    if (this.zoneCrossfadeTimer !== null) {
      clearTimeout(this.zoneCrossfadeTimer);
      this.zoneCrossfadeTimer = null;
    }
    this.zoneCrossfadeDucked = false;
    for (const node of this.fxNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.fxNodes = [];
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
    this.bgmWarmFilter = null;
    this.bgmSendBus = null;
    this.sfxReverbSend = null;
    this.ambienceBus = null;
    this.noiseBuf = null;
  }
}
