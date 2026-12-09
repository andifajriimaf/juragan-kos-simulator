const AUDIO_PREF_KEY = 'juragan_kos_audio_v1';

export interface AudioSettings {
  muted: boolean;
  master: number; // 0..1
  sfx: number; // 0..1
  bgm: number; // 0..1
}

export type FootstepSurface = 'tile' | 'road' | 'grass';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private bgmBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmTimer: number | null = null;
  private nextBgmTime = 0;
  private bgmStep = 0;
  private bgmDucked = false;
  private currentTimeOfDay = 8;
  private isRaining = false;
  private isSnowing = false;
  private isIndoors = false;

  // Continuous rain ambience nodes
  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  // Periodic nature & traffic ambience timers
  private birdCooldown = 3.5;
  private roosterCooldown = 6.0;
  private cricketCooldown = 2.0;
  private thunderCooldown = 14.0;
  private baksoCooldown = 24.0;
  private rondaCooldown = 30.0;
  private trafficCooldown = 1.4;
  private footstepTimer = 0;

  public settings: AudioSettings = {
    muted: false,
    master: 0.8,
    sfx: 0.85,
    bgm: 0.45,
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

  public updateSettings(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(AUDIO_PREF_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.syncRainGain();
  }

  private ensure(): AudioContext | null {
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
  public setDucking(ducked: boolean) {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    if (this.ctx && this.bgmBus) {
      this.bgmBus.gain.setTargetAtTime(ducked ? 0.5 : 1.0, this.ctx.currentTime, 0.12);
    }
  }

  private getDestNode(bus: 'sfx' | 'bgm' | 'ambience'): AudioNode | null {
    if (!this.ctx) return null;
    if (bus === 'bgm') return this.bgmBus ?? this.masterGain ?? this.ctx.destination;
    if (bus === 'ambience') return this.ambienceBus ?? this.masterGain ?? this.ctx.destination;
    return this.masterGain ?? this.ctx.destination;
  }

  private effectiveAmbienceVol(base: number): number {
    if (this.settings.muted) return 0;
    // Dedicated ambience level stays alive even when BGM music is muted (scales with master * sfx/bgm floor)
    const ambScale = Math.max(this.settings.sfx * 0.72, this.settings.bgm);
    return base * this.settings.master * ambScale;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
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

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    slideTo?: number,
    isBgm = false,
    filterHz?: number,
    busOverride?: 'sfx' | 'bgm' | 'ambience',
    pan?: number
  ) {
    const bus: 'sfx' | 'bgm' | 'ambience' = busOverride ?? (isBgm ? 'bgm' : 'sfx');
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
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol, now + (bus === 'bgm' ? 0.05 : 0.01));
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

  private noiseBurst(
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freq: number,
    q = 1.2,
    delay = 0,
    isBgm = false,
    busOverride?: 'sfx' | 'bgm' | 'ambience',
    pan?: number
  ) {
    const bus: 'sfx' | 'bgm' | 'ambience' = busOverride ?? (isBgm ? 'bgm' : 'sfx');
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

  private syncRainGain() {
    if (!this.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.ctx.currentTime;
    const targetVol = this.isRaining
      ? this.effectiveAmbienceVol(this.isIndoors ? 0.075 : 0.18)
      : this.isSnowing
      ? this.effectiveAmbienceVol(this.isIndoors ? 0.03 : 0.08)
      : 0.0001;
    this.rainGain.gain.setTargetAtTime(Math.max(0.0001, targetVol), now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(
      this.isSnowing ? (this.isIndoors ? 260 : 420) : this.isIndoors ? 480 : 980,
      now,
      0.3
    );
  }

  private ensureRainLoop() {
    if (this.rainSource || !this.ctx || this.ctx.state !== 'running') return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(this.ctx);
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1150;
    flt.Q.value = 0.65;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.getDestNode('ambience')!);
    src.start();
    this.rainSource = src;
    this.rainFilter = flt;
    this.rainGain = gain;
  }

  /** Called every animation frame from main loop for dynamic weather/time ambience & walking footsteps */
  public updateAmbience(
    dt: number,
    timeOfDay: number,
    weather: 'sunny' | 'rain' | 'snow',
    isWalking: boolean,
    isIndoors: boolean,
    surface: FootstepSurface,
    moveSpeedRatio = 1,
    timeSpeed = 1
  ) {
    this.currentTimeOfDay = timeOfDay;
    const rainingNow = weather === 'rain';
    const snowingNow = weather === 'snow';
    if (rainingNow !== this.isRaining || snowingNow !== this.isSnowing || isIndoors !== this.isIndoors) {
      this.isRaining = rainingNow;
      this.isSnowing = snowingNow;
      this.isIndoors = isIndoors;
      if (rainingNow || snowingNow) this.ensureRainLoop();
      this.syncRainGain();
    } else if ((rainingNow || snowingNow) && !this.rainSource) {
      this.ensureRainLoop();
      this.syncRainGain();
    }

    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;

    // Rhythmic footsteps synced to actual walking speed & timeSpeed
    if (isWalking) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.playFootstep(surface);
        const speedMult = Math.max(0.55, Math.min(1.85, moveSpeedRatio * Math.min(1.35, Math.max(0.85, timeSpeed))));
        this.footstepTimer = Math.max(0.18, Math.min(0.48, 0.34 / speedMult));
      }
    } else {
      this.footstepTimer = 0.08;
    }

    // Dynamic ambient nature SFX (morning birds, evening crickets, soft rain thunder)
    if (this.isRaining) {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = 18 + Math.random() * 20;
        this.playSoftThunder();
      }
    } else if (timeOfDay >= 5.5 && timeOfDay < 16.5 && !isIndoors) {
      if (timeOfDay < 8.5) {
        this.roosterCooldown -= dt;
        if (this.roosterCooldown <= 0) {
          this.roosterCooldown = 26 + Math.random() * 18;
          this.playRoosterCrow();
        }
      }
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 7.5 + Math.random() * 8.5;
        this.playBirdChirp();
      }
      if (timeOfDay >= 10.0 && timeOfDay < 17.5) {
        this.baksoCooldown -= dt;
        if (this.baksoCooldown <= 0) {
          this.baksoCooldown = 28 + Math.random() * 22;
          this.playBaksoClink();
        }
      }
    } else if ((timeOfDay >= 18.5 || timeOfDay < 5.2) && !isIndoors) {
      this.cricketCooldown -= dt;
      if (this.cricketCooldown <= 0) {
        this.cricketCooldown = 3.2 + Math.random() * 4.5;
        this.playCricketChirp();
      }
      if (timeOfDay >= 21.0 || timeOfDay < 3.5) {
        this.rondaCooldown -= dt;
        if (this.rondaCooldown <= 0) {
          this.rondaCooldown = 34 + Math.random() * 24;
          this.playKentongan();
        }
      }
    }
  }

  public startBgm() {
    if (this.bgmTimer !== null) return;
    // 4-mood cozy Indonesian acoustic / lo-fi Rhodes progressions (Pagi, Sore, Malam, Hujan)
    const dayChords: number[][] = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
    ];
    const sunsetChords: number[][] = [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 329.63, 349.23], // G13
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 440.0],  // Am
    ];
    const rainChords: number[][] = [
      [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
      [196.0, 246.94, 329.63, 392.0],          // G6
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    ];
    const dayMelody = [523.25, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25];
    const sunsetMelody = [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 493.88, 392.0];
    const rainMelody = [659.25, 587.33, 523.25, 493.88, 440.0, 392.0, 440.0, 523.25];
    const nightMelody = [392.0, 440.0, 329.63, 392.0, 349.23, 329.63, 293.66, 329.63];

    // Lookahead scheduler (25ms tick scheduling 150ms ahead on AudioContext clock — zero rhythm drift under heavy frames!)
    const BEAT_SEC = 0.68;
    const LOOKAHEAD_SEC = 0.15;
    this.nextBgmTime = 0;
    this.bgmTimer = window.setInterval(() => {
      if (this.settings.muted || this.settings.bgm <= 0.01 || !this.ctx || this.ctx.state !== 'running') {
        this.nextBgmTime = 0;
        return;
      }
      const now = this.ctx.currentTime;
      if (this.nextBgmTime < now - 0.5) this.nextBgmTime = now + 0.05;
      while (this.nextBgmTime < now + LOOKAHEAD_SEC) {
        const delay = Math.max(0, this.nextBgmTime - now);
        const isNight = this.currentTimeOfDay >= 18.5 || this.currentTimeOfDay < 5.5;
        const isSunset = !isNight && this.currentTimeOfDay >= 15.5 && this.currentTimeOfDay < 18.5;
        const activeChords = this.isRaining ? rainChords : isSunset ? sunsetChords : dayChords;
        const bar = Math.floor(this.bgmStep / 4) % activeChords.length;
        const beat = this.bgmStep % 4;
        const chord = activeChords[bar];

        // Soft warm strummed pad on beat 0
        if (beat === 0) {
          const padFilter = this.isRaining ? 720 : isNight ? 780 : 950;
          chord.forEach((freq, idx) => {
            this.tone(freq, 2.25, 'triangle', isNight || this.isRaining ? 0.022 : 0.028, delay + idx * 0.048, undefined, true, padFilter, 'bgm');
          });
          // Warm sub bass
          this.tone(chord[0] * 0.5, 2.3, 'sine', 0.04, delay, undefined, true, 320, 'bgm');
        }

        // Gentle pentatonic plucked melody note (skips some beats for cozy breathing room)
        const mel = this.isRaining ? rainMelody : isNight ? nightMelody : isSunset ? sunsetMelody : dayMelody;
        if (beat === 0 || beat === 2 || (beat === 3 && !isNight && !this.isRaining)) {
          const note = mel[this.bgmStep % mel.length];
          this.tone(note, isNight || this.isRaining ? 0.98 : 0.65, 'sine', isNight || this.isRaining ? 0.03 : 0.042, delay + 0.02, undefined, true, 1500, 'bgm');
        }

        this.bgmStep++;
        this.nextBgmTime += BEAT_SEC;
      }
    }, 25);
  }

  private bgmPausedByVisibility = false;
  private bgmPausedByMenu = false;
  private bgmWasRunningBeforePause = false;

  /** Hentikan sementara BGM & AudioContext saat menu Pause dibuka, lalu lanjutkan saat ditutup. */
  public setGamePaused(paused: boolean) {
    if (paused === this.bgmPausedByMenu) return;
    this.bgmPausedByMenu = paused;
    if (paused) {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
        this.bgmWasRunningBeforePause = true;
      }
      this.nextBgmTime = 0;
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (!this.bgmPausedByVisibility) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.bgmWasRunningBeforePause) {
        this.bgmWasRunningBeforePause = false;
        this.startBgm();
      }
    }
  }

  /** Hentikan sementara scheduler BGM 25ms & suspend AudioContext saat tab/aplikasi masuk background (hemat baterai HP). */
  public pauseForBackground() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
      this.bgmPausedByVisibility = true;
    }
    this.nextBgmTime = 0;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  /** Lanjutkan AudioContext & scheduler BGM saat pemain kembali ke tab/aplikasi. */
  public resumeFromBackground() {
    if (this.bgmPausedByMenu) {
      this.bgmPausedByVisibility = false;
      return;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmPausedByVisibility) {
      this.bgmPausedByVisibility = false;
      this.startBgm();
    }
  }

  /** Bersihkan timer & AudioContext saat halaman benar-benar ditutup. */
  public dispose() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmPausedByVisibility = false;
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
    this.rainSource = null;
    this.rainFilter = null;
    this.rainGain = null;
    this.nextBgmTime = 0;
    this.bgmStep = 0;
  }

  /** Realistic FM-synthesized Indonesian neighborhood songbird (burung gereja / kutilang) — stereo panned & independent of BGM mute */
  private playBirdChirp() {
    const volScale = this.effectiveAmbienceVol(0.022);
    if (!this.ctx || volScale <= 0.001) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 2); // 2–3 crisp natural chirps
    const baseFreq = 3500 + Math.random() * 1100; // Real songbird syrinx register (3.5–4.6 kHz)
    const pan = (Math.random() * 2 - 1) * 0.6;
    const distAtten = 0.72 + Math.random() * 0.28;
    let offset = 0;

    for (let i = 0; i < syllables; i++) {
      const dur = 0.042 + Math.random() * 0.026;
      const t0 = now + offset;
      const t1 = t0 + dur;

      // Carrier oscillator (main syrinx voice)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f0 = baseFreq * (0.94 + Math.random() * 0.14);
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(f0 * (i % 2 === 0 ? 1.18 : 0.84), t0 + dur * 0.65);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, t1);

      // Fast FM modulator (bird throat flutter / trill)
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(42 + Math.random() * 28, t0);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(160 + Math.random() * 120, t0);
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      // Soft natural bandpass + gentle volume envelope so it sits softly in the trees
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f0, t0);
      bp.Q.setValueAtTime(2.6, t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(volScale * distAtten, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(bp);
      bp.connect(env);
      const dest = this.getDestNode('ambience')!;
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(pan, t0);
        env.connect(panner);
        panner.connect(dest);
      } else {
        env.connect(dest);
      }

      osc.start(t0);
      mod.start(t0);
      osc.stop(t1 + 0.015);
      mod.stop(t1 + 0.015);

      offset += dur + 0.045 + Math.random() * 0.05;
    }
  }

  /** Iconic distant Indonesian tukang bakso / mie ayam ceramic bowl clink ("ting-ting-ting!") */
  private playBaksoClink() {
    if (!this.ctx || this.settings.muted) return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.25);
    const hits = [0, 0.17, 0.34, 0.68, 0.85];
    for (const d of hits) {
      this.tone(2480 + Math.random() * 60, 0.085, 'sine', 0.016, d, 2420, false, 3200, 'ambience', pan);
      this.tone(4960, 0.045, 'triangle', 0.007, d, 4880, false, 5400, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian night patrol bamboo kentongan ("tok-tok-tok") */
  private playKentongan() {
    if (!this.ctx || this.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    const hits = [0, 0.24, 0.48];
    for (const d of hits) {
      this.tone(360, 0.09, 'triangle', 0.022, d, 290, false, 750, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian morning rooster crow (kukuruyuk!) */
  private playRoosterCrow() {
    if (!this.ctx || this.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.6;
    this.tone(540, 0.14, 'sawtooth', 0.022, 0, 620, false, 1400, 'ambience', pan);
    this.tone(680, 0.13, 'sawtooth', 0.025, 0.16, 760, false, 1500, 'ambience', pan);
    this.tone(720, 0.12, 'sawtooth', 0.024, 0.31, 660, false, 1400, 'ambience', pan);
    this.tone(860, 0.52, 'sawtooth', 0.028, 0.45, 580, false, 1550, 'ambience', pan);
  }

  private playCricketChirp() {
    const f = 3850 + Math.random() * 250;
    const pan = (Math.random() * 2 - 1) * 0.6;
    for (let i = 0; i < 3; i++) {
      this.tone(f, 0.045, 'sine', 0.018, i * 0.075, f * 0.98, false, undefined, 'ambience', pan);
    }
  }

  private playSoftThunder() {
    const pan = (Math.random() * 2 - 1) * 0.45;
    // Crisp 1–3 kHz upper crack audible on phone speakers, followed by warm deep rumble!
    this.noiseBurst(0.11, 0.1, 'bandpass', 1900, 1.4, 0, false, 'ambience', pan);
    this.noiseBurst(0.32, 0.09, 'bandpass', 900, 0.9, 0.06, false, 'ambience', pan);
    this.noiseBurst(1.9, 0.16, 'lowpass', 180, 0.8, 0.1, false, 'ambience', pan);
    this.tone(68, 1.4, 'sine', 0.045, 0.14, 38, false, 150, 'ambience', pan);
  }

  playFootstep(surface: FootstepSurface = 'tile') {
    if (surface === 'tile') {
      this.noiseBurst(0.055, 0.07, 'bandpass', 1150 + Math.random() * 220, 2.2);
      this.tone(135 + Math.random() * 20, 0.045, 'triangle', 0.04, 0, 75);
    } else if (surface === 'grass') {
      this.noiseBurst(0.075, 0.065, 'bandpass', 780 + Math.random() * 180, 1.2);
    } else {
      // Asphalt / sidewalk
      this.noiseBurst(0.06, 0.085, 'bandpass', 920 + Math.random() * 180, 1.6);
      this.tone(110 + Math.random() * 15, 0.05, 'sine', 0.045, 0, 62);
    }
  }

  /** Realistic 3-tap hollow wooden door knock (tok-tok-tok!) */
  playKnock() {
    for (let i = 0; i < 3; i++) {
      const d = i * 0.145;
      this.tone(240 + i * 8, 0.075, 'triangle', 0.14, d, 115, false, 650);
      this.noiseBurst(0.04, 0.12, 'bandpass', 580, 2.4, d);
    }
  }

  /** Crisp wall light switch mechanical click (ceklek!) */
  playSwitch(on: boolean) {
    this.noiseBurst(0.025, 0.16, 'highpass', 1800, 1.5, 0);
    this.tone(on ? 920 : 640, 0.035, 'triangle', 0.11, 0, on ? 1280 : 420);
  }

  /** Pleasant 2-tone WhatsApp notification pop */
  playWhatsapp() {
    this.tone(660, 0.085, 'sine', 0.11, 0, 740);
    this.tone(988, 0.16, 'sine', 0.12, 0.075);
  }

  /** Warm Animal-Crossing / Warung-Life style friendly NPC vocal blip */
  playNpcVoice(gender: 'male' | 'female' = 'male', mood: 'happy' | 'angry' | 'neutral' = 'neutral') {
    const base = gender === 'female' ? 360 : 215;
    const mult = mood === 'happy' ? 1.12 : mood === 'angry' ? 0.88 : 1.0;
    const syllables = mood === 'angry' ? 2 : 3;
    for (let i = 0; i < syllables; i++) {
      const f = base * mult * (0.94 + Math.random() * 0.18);
      const slide = mood === 'happy' ? f * 1.12 : mood === 'angry' ? f * 0.86 : f * 1.03;
      this.tone(f, 0.075, 'triangle', 0.085, i * 0.075, slide, false, 1100);
    }
  }

  /** Bubbly laundry washing start SFX */
  playLaundryWash() {
    this.noiseBurst(0.28, 0.14, 'bandpass', 620, 1.8, 0);
    this.tone(280, 0.14, 'sine', 0.08, 0.04, 460);
    this.tone(360, 0.16, 'sine', 0.08, 0.14, 580);
  }

  playCash() {
    // Crisp metallic coin clink + register bell
    this.noiseBurst(0.04, 0.1, 'highpass', 3200, 1.5, 0);
    this.tone(1046.5, 0.11, 'triangle', 0.14, 0);
    this.tone(1318.5, 0.16, 'triangle', 0.15, 0.065);
    this.tone(2093.0, 0.28, 'sine', 0.11, 0.13);
  }

  playClick() {
    this.noiseBurst(0.018, 0.07, 'highpass', 2200, 1.4, 0);
    this.tone(560, 0.042, 'triangle', 0.075, 0, 680);
  }

  playDoor(open: boolean) {
    // Latch click + warm wooden swing
    this.noiseBurst(0.03, 0.11, 'bandpass', 1400, 2.0, 0);
    this.tone(open ? 190 : 250, 0.16, 'triangle', 0.09, 0.02, open ? 285 : 145, false, 520);
    if (!open) {
      // Soft wooden close thud
      this.tone(110, 0.09, 'sine', 0.12, 0.14, 58);
    }
  }

  playSweep() {
    // Realistic soft broom bristle swoosh (srek-srek!)
    this.noiseBurst(0.16, 0.16, 'bandpass', 1350, 1.1, 0);
    this.noiseBurst(0.18, 0.15, 'bandpass', 1550, 1.1, 0.15);
  }

  playRepair() {
    // Tool ratchet clicks + bright done chime
    this.noiseBurst(0.035, 0.14, 'bandpass', 1900, 2.2, 0);
    this.noiseBurst(0.035, 0.14, 'bandpass', 2200, 2.2, 0.09);
    this.tone(523.25, 0.11, 'triangle', 0.11, 0.16);
    this.tone(783.99, 0.18, 'triangle', 0.12, 0.24);
    this.tone(1046.5, 0.24, 'sine', 0.1, 0.32);
  }

  /** Realistic Indonesian vehicle horn — clearly distinct between motor (high sharp beep) & mobil (deep dual-tone) */
  public playHorn(kind: 'car' | 'motor' = 'car') {
    if (kind === 'motor') {
      // High, punchy Indonesian scooter/motor horn (TIIIT-TIIT!)
      this.tone(860, 0.12, 'square', 0.13, 0, 845, false, 2200);
      this.tone(1720, 0.12, 'triangle', 0.06, 0, 1690, false, 2800);
      this.tone(860, 0.19, 'square', 0.14, 0.16, 835, false, 2200);
      this.tone(1720, 0.19, 'triangle', 0.06, 0.16, 1670, false, 2800);
    } else {
      // Deep, rich dual-tone Indonesian car/MPV horn (TIIIIN-TIIIIN!!)
      this.tone(330, 0.18, 'sawtooth', 0.14, 0, 326, false, 1050);
      this.tone(415, 0.18, 'sawtooth', 0.13, 0, 411, false, 1150);
      this.tone(330, 0.42, 'sawtooth', 0.15, 0.22, 324, false, 1050);
      this.tone(415, 0.42, 'sawtooth', 0.14, 0.22, 409, false, 1150);
    }
  }

  /** Crisp frying-oil sizzle & charcoal grill crackle for Warung Tenda cooking */
  public playSizzle(kind: 'fry' | 'fan' = 'fry') {
    if (!this.ctx || this.settings.muted) return;
    if (kind === 'fry') {
      this.noiseBurst(0.55, 0.085, 'highpass', 2400, 0.9, 0, false);
      this.noiseBurst(0.42, 0.055, 'bandpass', 4200, 1.4, 0.06, false);
    } else {
      // Bamboo fan whoosh + ember crackle
      this.noiseBurst(0.28, 0.075, 'bandpass', 900, 0.8, 0, false);
      this.noiseBurst(0.18, 0.05, 'highpass', 3200, 1.1, 0.08, false);
    }
  }

  /** Soft, natural passing-vehicle tire & wind whoosh synced with 3D street vehicles (no harsh buzz!) */
  public updateTrafficAudio(
    dt: number,
    nearRoad: boolean,
    passingVehicle?: { kind: 'motor' | 'car'; proximity: number } | null
  ) {
    if (!nearRoad || !this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;
    this.trafficCooldown -= dt;
    if (this.trafficCooldown <= 0 && passingVehicle) {
      this.trafficCooldown = passingVehicle.kind === 'motor' ? 2.4 + Math.random() * 1.2 : 2.8 + Math.random() * 1.4;
      const vol = Math.min(1, passingVehicle.proximity * 0.75);
      if (passingVehicle.kind === 'motor') {
        // Gentle scooter purr + light wind whoosh (triangle + filtered air noise, zero harsh sawtooth)
        const fStart = 210 + Math.random() * 35;
        this.tone(fStart, 0.72, 'triangle', 0.032 * vol, 0, fStart * 0.72, true, 520);
        this.noiseBurst(0.65, 0.055 * vol, 'bandpass', 540, 1.1, 0.03, true);
      } else {
        // Smooth car tire-on-asphalt whoosh + subtle low hum (no buzzy sawtooth!)
        const fStart = 112 + Math.random() * 16;
        this.tone(fStart, 0.95, 'sine', 0.034 * vol, 0, fStart * 0.8, true, 220);
        this.noiseBurst(0.95, 0.08 * vol, 'bandpass', 360, 0.7, 0.02, true);
        this.noiseBurst(0.85, 0.045 * vol, 'lowpass', 280, 0.6, 0.05, true);
      }
    }
  }

  playAlert() {
    this.tone(520, 0.12, 'sine', 0.1, 0);
    this.tone(390, 0.18, 'sine', 0.1, 0.13);
  }

  playBell() {
    this.tone(784, 0.15, 'sine', 0.11, 0);
    this.tone(1046.5, 0.3, 'sine', 0.11, 0.12);
  }

  playPlace() {
    // Solid wood placement thud + cozy pop
    this.tone(145, 0.09, 'sine', 0.15, 0, 72);
    this.noiseBurst(0.04, 0.1, 'bandpass', 720, 1.5, 0);
    this.tone(540, 0.13, 'triangle', 0.1, 0.055, 680);
  }
}

export const sfx = new SoundEngine();
