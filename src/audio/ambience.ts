import type { AudioCore, FootstepSurface } from './core.ts';
import { getRainAmbienceMix, getRainOneShotMix } from './rainMuffle.ts';

export type AmbienceZone = 'kos' | 'left_lot' | 'market';

/** Weather/time-of-day ambience: rain loop, footsteps, nature and neighborhood sounds, passing traffic. */
export class AmbiencePlayer {
  timeOfDay = 8;
  isRaining = false;
  isSnowing = false;
  private isIndoors = false;
  zone: AmbienceZone = 'kos';

  // Continuous rain/snow ambience nodes (dual-layer filtered patter + soft drizzle)
  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private drizzleFilter: BiquadFilterNode | null = null;
  private drizzleGain: GainNode | null = null;

  // Periodic nature & traffic ambience timers
  private birdCooldown = 3.5;
  private roosterCooldown = 6.0;
  private cricketCooldown = 2.0;
  private cicadaCooldown = 4.5;
  private breezeCooldown = 9.0;
  private waterTrickleCooldown = 7.5;
  private marketChatterCooldown = 4.2;
  private rainDropCooldown = 1.4;
  private winterWindCooldown = 5.0;
  private baksoCooldown = 16.0;
  private vendorBellCooldown = 22.0;
  private rondaCooldown = 26.0;
  private tokekCooldown = 36.0;
  private frogCooldown = 7.0;
  private postRainFrogs = 0;
  private trafficCooldown = 1.4;
  private footstepTimer = 0;

  private readonly core: AudioCore;
  private readonly playFootstep: (surface: FootstepSurface) => void;

  constructor(core: AudioCore, playFootstep: (surface: FootstepSurface) => void) {
    this.core = core;
    this.playFootstep = playFootstep;
  }

  /** Setel volume & nada lapisan hujan/drizzle pada node yang sudah ada sesuai status indoor (di dalam kamar = lebih teredam dari balik atap). */
  syncRainGain() {
    if (!this.core.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.core.ctx.currentTime;
    const mix = getRainAmbienceMix(this.isIndoors);
    const targetVol = this.isRaining
      ? this.core.effectiveAmbienceVol(mix.rainGain)
      : this.isSnowing
        ? this.core.effectiveAmbienceVol(mix.snowGain)
        : 0.0001;
    this.rainGain.gain.setTargetAtTime(Math.max(0.0001, targetVol), now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(
      this.isSnowing ? mix.snowFilterHz : mix.rainFilterHz,
      now,
      0.32
    );
    if (this.drizzleGain && this.drizzleFilter) {
      const drizzleVol = this.isRaining ? this.core.effectiveAmbienceVol(mix.drizzleGain) : 0.0001;
      this.drizzleGain.gain.setTargetAtTime(Math.max(0.0001, drizzleVol), now, 0.35);
      this.drizzleFilter.frequency.setTargetAtTime(mix.drizzleFilterHz, now, 0.32);
    }
  }

  private ensureRainLoop() {
    if (this.core.playbackBlocked || this.rainSource || !this.core.ctx || this.core.ctx.state !== 'running') return;
    const ctx = this.core.ctx;
    const dest = this.core.getDestNode('ambience')!;
    const src = ctx.createBufferSource();
    src.buffer = this.core.getNoiseBuffer(ctx);
    src.loop = true;

    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 840;
    flt.Q.value = 0.65;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(flt);
    flt.connect(gain);
    gain.connect(dest);

    // Secondary airy high-mid rain drizzle layer (muted during snow)
    const dFlt = ctx.createBiquadFilter();
    dFlt.type = 'bandpass';
    dFlt.frequency.value = 2350;
    dFlt.Q.value = 0.9;
    const dGain = ctx.createGain();
    dGain.gain.value = 0.0001;
    src.connect(dFlt);
    dFlt.connect(dGain);
    dGain.connect(dest);

    src.start();
    this.rainSource = src;
    this.rainFilter = flt;
    this.rainGain = gain;
    this.drizzleFilter = dFlt;
    this.drizzleGain = dGain;
  }

  /** Called every animation frame from main loop for dynamic weather/time ambience & walking footsteps */
  update(
    dt: number,
    timeOfDay: number,
    weather: 'sunny' | 'rain' | 'cloudy',
    isWalking: boolean,
    isIndoors: boolean,
    surface: FootstepSurface,
    moveSpeedRatio = 1,
    timeSpeed = 1,
    zone: AmbienceZone = 'kos'
  ) {
    this.timeOfDay = timeOfDay;
    this.zone = zone;
    const rainingNow = weather === 'rain';
    const snowingNow = false;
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

    if (this.core.playbackBlocked || !this.core.ctx || this.core.ctx.state !== 'running' || this.core.settings.muted) return;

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

    // Dynamic Indonesian neighborhood & nature ambience (attenuated indoors instead of muted completely)
    const indoorMul = isIndoors ? 0.38 : 1.0;
    const isNightHour = timeOfDay >= 18.5 || timeOfDay < 5.3;
    this.postRainFrogs = rainingNow ? 25 : Math.max(0, this.postRainFrogs - dt);
    if (!rainingNow && this.postRainFrogs > 0 && (isNightHour || zone === 'left_lot')) {
      this.frogCooldown -= dt;
      if (this.frogCooldown <= 0) {
        this.frogCooldown = 6 + Math.random() * 7;
        this.playRainFrog(indoorMul);
      }
    }


    if (this.isRaining) {
      this.rainDropCooldown -= dt;
      if (this.rainDropCooldown <= 0) {
        this.rainDropCooldown = 0.9 + Math.random() * 1.6;
        this.playRainDrop(isIndoors);
      }
      if (isNightHour) {
        this.frogCooldown -= dt;
        if (this.frogCooldown <= 0) {
          this.frogCooldown = 5.5 + Math.random() * 6.5;
          this.playRainFrog(indoorMul);
        }
      }
    } else if (this.isSnowing) {
      this.winterWindCooldown -= dt;
      if (this.winterWindCooldown <= 0) {
        this.winterWindCooldown = 5.5 + Math.random() * 6.5;
        this.playWinterWind(indoorMul);
      }
      if (isNightHour) {
        this.cricketCooldown -= dt;
        if (this.cricketCooldown <= 0) {
          this.cricketCooldown = 4.0 + Math.random() * 4.5;
          this.playSnowSparkle(indoorMul);
        }
      }
    } else if (timeOfDay >= 5.3 && timeOfDay < 16.5) {
      if (timeOfDay < 8.8) {
        this.roosterCooldown -= dt;
        if (this.roosterCooldown <= 0) {
          this.roosterCooldown = 18 + Math.random() * 14;
          this.playRoosterCrow(indoorMul);
        }
      }
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 4.8 + Math.random() * 5.8;
        this.playBirdChirp(indoorMul);
      }
      if (timeOfDay >= 10.0 && timeOfDay < 17.5) {
        this.baksoCooldown -= dt;
        if (this.baksoCooldown <= 0) {
          this.baksoCooldown = 18 + Math.random() * 16;
          this.playBaksoClink(indoorMul);
        }
      }
      if (timeOfDay >= 12.0 && !isIndoors) {
        this.breezeCooldown -= dt;
        if (this.breezeCooldown <= 0) {
          this.breezeCooldown = 13 + Math.random() * 10;
          this.playSoftBreeze();
        }
      }
      if (!isIndoors) {
        this.waterTrickleCooldown -= dt;
        if (this.waterTrickleCooldown <= 0) {
          this.waterTrickleCooldown =
            this.zone === 'left_lot' ? 3.1 + Math.random() * 2.8 : 6.5 + Math.random() * 6.0;
          this.playWaterTrickle(this.zone === 'left_lot' ? 1.45 : 1.0);
        }
      }
    } else if (timeOfDay >= 16.5 && timeOfDay < 18.5) {
      // Cozy Indonesian golden-hour / senja ambience: gentle cicadas (tonggeret), returning birds, & street vendor bell
      this.cicadaCooldown -= dt;
      if (this.cicadaCooldown <= 0) {
        this.cicadaCooldown = 4.5 + Math.random() * 4.2;
        this.playCicadaHum(indoorMul);
      }
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 7.5 + Math.random() * 6.5;
        this.playBirdChirp(indoorMul);
      }
      this.vendorBellCooldown -= dt;
      if (this.vendorBellCooldown <= 0) {
        this.vendorBellCooldown = 20 + Math.random() * 16;
        this.playStreetVendorBell(indoorMul);
      }
      if (!isIndoors) {
        this.breezeCooldown -= dt;
        if (this.breezeCooldown <= 0) {
          this.breezeCooldown = 11 + Math.random() * 9;
          this.playSoftBreeze();
        }
      }
    } else if (isNightHour) {
      // Iconic Indonesian night crickets (jangkrik) — rhythmic & softly audible even inside rooms
      this.cricketCooldown -= dt;
      if (this.cricketCooldown <= 0) {
        this.cricketCooldown = 1.6 + Math.random() * 1.9;
        this.playCricketChirp(indoorMul);
      }
      // Occasional distant house gecko (tokek) call at night
      this.tokekCooldown -= dt;
      if (this.tokekCooldown <= 0) {
        this.tokekCooldown = 38 + Math.random() * 30;
        this.playTokekCall(indoorMul);
      }
      if (timeOfDay >= 21.0 || timeOfDay < 3.5) {
        this.rondaCooldown -= dt;
        if (this.rondaCooldown <= 0) {
          this.rondaCooldown = 28 + Math.random() * 20;
          this.playKentongan(indoorMul);
        }
      }
    }
    // Zone-specific ambient accents (pond trickle in Lahan Usaha & gentle stall bustle in Pasar RT 04)
    if (!this.isRaining && !this.isSnowing && !isIndoors) {
      if (this.zone === 'left_lot' && (timeOfDay >= 16.5 || timeOfDay < 5.3)) {
        this.waterTrickleCooldown -= dt;
        if (this.waterTrickleCooldown <= 0) {
          this.waterTrickleCooldown = 3.8 + Math.random() * 3.4;
          this.playWaterTrickle(1.25);
        }
      } else if (this.zone === 'market' && timeOfDay >= 6.0 && timeOfDay < 21.0) {
        this.marketChatterCooldown -= dt;
        if (this.marketChatterCooldown <= 0) {
          this.marketChatterCooldown = 3.6 + Math.random() * 3.4;
          this.playMarketChatter(indoorMul);
        }
      }
    }
  }

  /** Soft, natural passing-vehicle tire & wind whoosh synced with 3D street vehicles (no harsh buzz!) */
  updateTraffic(
    dt: number,
    nearRoad: boolean,
    passingVehicle?: { kind: 'motor' | 'car'; proximity: number } | null
  ) {
    if (!nearRoad || this.core.playbackBlocked || !this.core.ctx || this.core.ctx.state !== 'running' || this.core.settings.muted) return;
    this.trafficCooldown -= dt;
    if (this.trafficCooldown <= 0 && passingVehicle) {
      this.trafficCooldown = passingVehicle.kind === 'motor' ? 2.4 + Math.random() * 1.2 : 2.8 + Math.random() * 1.4;
      const vol = Math.min(1, passingVehicle.proximity * 0.75);
      if (passingVehicle.kind === 'motor') {
        // Gentle scooter purr + light wind whoosh (triangle + filtered air noise, zero harsh sawtooth)
        const fStart = 210 + Math.random() * 35;
        this.core.tone(fStart, 0.72, 'triangle', 0.032 * vol, 0, fStart * 0.72, false, 520, 'ambience');
        this.core.noiseBurst(0.65, 0.055 * vol, 'bandpass', 540, 1.1, 0.03, false, 'ambience');
      } else {
        // Smooth car tire-on-asphalt whoosh + subtle low hum (no buzzy sawtooth!)
        const fStart = 112 + Math.random() * 16;
        this.core.tone(fStart, 0.95, 'sine', 0.034 * vol, 0, fStart * 0.8, false, 220, 'ambience');
        this.core.noiseBurst(0.95, 0.08 * vol, 'bandpass', 360, 0.7, 0.02, false, 'ambience');
        this.core.noiseBurst(0.85, 0.045 * vol, 'lowpass', 280, 0.6, 0.05, false, 'ambience');
      }
    }
  }

  /** Stop and forget rain/snow nodes after their AudioContext was closed. */
  resetNodes() {
    try {
      this.rainSource?.stop();
    } catch {
      // ignore
    }
    this.rainSource?.disconnect();
    this.rainFilter?.disconnect();
    this.rainGain?.disconnect();
    this.drizzleFilter?.disconnect();
    this.drizzleGain?.disconnect();
    this.rainSource = null;
    this.rainFilter = null;
    this.rainGain = null;
    this.drizzleFilter = null;
    this.drizzleGain = null;
  }

  /** Realistic FM-synthesized Indonesian neighborhood songbird (burung gereja / kutilang) — stereo panned & independent of BGM mute */
  private playBirdChirp(volMul = 1) {
    const volScale = this.core.effectiveAmbienceVol(0.028 * volMul);
    if (!this.core.ctx || volScale <= 0.001) return;
    const ctx = this.core.ctx;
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
      const dest = this.core.getDestNode('ambience')!;
      let panner: StereoPannerNode | null = null;
      if (typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(pan, t0);
        env.connect(panner);
        panner.connect(dest);
      } else {
        env.connect(dest);
      }

      osc.onended = () => {
        osc.disconnect();
        mod.disconnect();
        modGain.disconnect();
        bp.disconnect();
        env.disconnect();
        if (panner) panner.disconnect();
      };
      osc.start(t0);
      mod.start(t0);
      osc.stop(t1 + 0.015);
      mod.stop(t1 + 0.015);

      offset += dur + 0.045 + Math.random() * 0.05;
    }
  }

  /** Iconic distant Indonesian tukang bakso / mie ayam ceramic bowl clink ("ting-ting-ting!") */
  private playBaksoClink(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.25);
    const hits = [0, 0.17, 0.34, 0.68, 0.85];
    for (const d of hits) {
      this.core.tone(2480 + Math.random() * 60, 0.085, 'sine', 0.02 * volMul, d, 2420, false, 3200, 'ambience', pan);
      this.core.tone(4960, 0.045, 'triangle', 0.009 * volMul, d, 4880, false, 5400, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian night patrol bamboo kentongan ("tok-tok-tok") */
  private playKentongan(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    const hits = [0, 0.24, 0.48];
    for (const d of hits) {
      this.core.tone(360, 0.09, 'triangle', 0.026 * volMul, d, 290, false, 750, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian morning rooster crow (kukuruyuk!) */
  private playRoosterCrow(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.6;
    this.core.tone(540, 0.14, 'sawtooth', 0.025 * volMul, 0, 620, false, 1400, 'ambience', pan);
    this.core.tone(680, 0.13, 'sawtooth', 0.028 * volMul, 0.16, 760, false, 1500, 'ambience', pan);
    this.core.tone(720, 0.12, 'sawtooth', 0.026 * volMul, 0.31, 660, false, 1400, 'ambience', pan);
    this.core.tone(860, 0.52, 'sawtooth', 0.03 * volMul, 0.45, 580, false, 1550, 'ambience', pan);
  }

  /** Layered Indonesian night crickets (jangkrik) with rhythmic 4–5 pulse chirps */
  private playCricketChirp(volMul = 1) {
    const f = 3950 + Math.random() * 320;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const pulses = 4 + (Math.random() < 0.45 ? 1 : 0);
    for (let i = 0; i < pulses; i++) {
      this.core.tone(f, 0.042, 'sine', 0.028 * volMul, i * 0.068, f * 0.985, false, 4800, 'ambience', pan);
      this.core.tone(f * 1.018, 0.036, 'triangle', 0.012 * volMul, i * 0.068 + 0.004, f * 0.995, false, 5200, 'ambience', pan);
    }
  }

  /** Iconic distant Indonesian house gecko ("to-kek!") call at night */
  private playTokekCall(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    const repeats = 2;
    for (let i = 0; i < repeats; i++) {
      const baseD = i * 0.95;
      // "To-" (low resonant bark)
      this.core.tone(420, 0.14, 'triangle', 0.02 * volMul, baseD, 340, false, 900, 'ambience', pan);
      // "-kek!" (bright descending rasp)
      this.core.tone(680, 0.24, 'triangle', 0.024 * volMul, baseD + 0.2, 410, false, 1300, 'ambience', pan);
      this.core.noiseBurst(0.14, 0.012 * volMul, 'bandpass', 1100, 2.2, baseD + 0.2, false, 'ambience', pan);
    }
  }

  /** Cozy Indonesian night-rain frog croak ("kong-kong") */
  private playRainFrog(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.6;
    const base = 210 + Math.random() * 45;
    for (let i = 0; i < 2; i++) {
      const d = i * 0.28;
      this.core.tone(base, 0.16, 'triangle', 0.024 * volMul, d, base * 1.32, false, 720, 'ambience', pan);
      this.core.tone(base * 2, 0.11, 'sine', 0.01 * volMul, d + 0.02, base * 2.4, false, 1100, 'ambience', pan);
    }
  }

  /** Soft Indonesian dusk cicada / tonggeret hum during golden hour (16:30–18:30) */
  private playCicadaHum(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const base = 4200 + Math.random() * 320;
    this.core.tone(base, 0.95, 'sine', 0.015 * volMul, 0, base * 0.99, false, 4800, 'ambience', pan);
    this.core.tone(base * 1.012, 0.9, 'sine', 0.011 * volMul, 0.04, base * 1.005, false, 4800, 'ambience', pan);
  }

  /** Soft distant afternoon street-vendor handbell (es podeng / tahu bulat / kue putu vibe) */
  private playStreetVendorBell(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.25);
    const hits = [0, 0.22, 0.44];
    for (let i = 0; i < hits.length; i++) {
      const f = i === 1 ? 1567.98 : 1318.51; // E6 - G6 - E6 gentle bell
      this.core.tone(f, 0.18, 'sine', 0.017 * volMul, hits[i], f * 0.995, false, 2400, 'ambience', pan);
      this.core.tone(f * 2, 0.09, 'triangle', 0.007 * volMul, hits[i], f * 1.99, false, 4200, 'ambience', pan);
    }
  }

  /** Gentle warm yard breeze rustling through trees */
  private playSoftBreeze() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.4;
    this.core.noiseBurst(1.6, 0.022, 'bandpass', 520, 1.2, 0, false, 'ambience', pan);
  }

  /** Delicate close raindrop plinks on terrace/leaves during rain; lebih teredam di dalam kamar. */
  private playRainDrop(indoors = false) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const mix = getRainOneShotMix(indoors);
    const f = (920 + Math.random() * 680) * mix.toneMul;
    this.core.tone(
      f,
      mix.decaySec,
      'sine',
      0.016 * mix.volumeMul,
      0,
      f * 1.38,
      false,
      mix.filterHz,
      'ambience',
      pan,
      0.004,
      false
    );
  }

  /** Soft cold winter wind swell during snow */
  private playWinterWind(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    this.core.noiseBurst(2.2, 0.03 * volMul, 'bandpass', 360 + Math.random() * 140, 2.0, 0, false, 'ambience', pan);
    this.core.tone(240 + Math.random() * 50, 1.8, 'sine', 0.007 * volMul, 0.15, 190, false, 520, 'ambience', pan, 0.45, false);
  }

  /** Faint icy crystalline chime sparkle during snowy evenings */
  private playSnowSparkle(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.6;
    const f = 1760 + Math.random() * 520;
    this.core.tone(f, 0.28, 'sine', 0.01 * volMul, 0, undefined, false, 3600, 'ambience', pan, 0.015, false);
  }

  /** Subtle outdoor garden pond / fountain water trickle */
  private playWaterTrickle(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.45;
    this.core.noiseBurst(0.45, 0.015 * volMul, 'bandpass', 1450, 1.6, 0, false, 'ambience', pan);
    const f = 760 + Math.random() * 340;
    this.core.tone(f, 0.06, 'sine', 0.011 * volMul, 0.08, f * 1.28, false, 2200, 'ambience', pan, 0.005, false);
    this.core.tone(f * 1.18, 0.06, 'sine', 0.009 * volMul, 0.2, f * 1.45, false, 2400, 'ambience', pan, 0.005, false);
  }

  /** Gentle kampung market stall murmur + occasional soft brass stall clink */
  private playMarketChatter(volMul = 1) {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    this.core.noiseBurst(0.55, 0.016 * volMul, 'bandpass', 620 + Math.random() * 260, 2.2, 0, false, 'ambience', pan);
    this.core.noiseBurst(0.38, 0.012 * volMul, 'bandpass', 980 + Math.random() * 320, 2.6, 0.14, false, 'ambience', -pan * 0.7);
    if (Math.random() < 0.45) {
      const bellFreq = 1180 + Math.random() * 260;
      this.core.tone(bellFreq, 0.12, 'triangle', 0.011 * volMul, 0.08, undefined, false, 2800, 'ambience', pan * 0.6, 0.006, false);
    }
  }
}
