import type { AudioCore, FootstepSurface } from './core.ts';

/** Weather/time-of-day ambience: rain loop, footsteps, nature and neighborhood sounds, passing traffic. */
export class AmbiencePlayer {
  timeOfDay = 8;
  isRaining = false;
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
  private cicadaCooldown = 4.5;
  private breezeCooldown = 9.0;
  private thunderCooldown = 14.0;
  private baksoCooldown = 24.0;
  private vendorBellCooldown = 28.0;
  private rondaCooldown = 30.0;
  private trafficCooldown = 1.4;
  private footstepTimer = 0;

  private readonly core: AudioCore;
  private readonly playFootstep: (surface: FootstepSurface) => void;

  constructor(core: AudioCore, playFootstep: (surface: FootstepSurface) => void) {
    this.core = core;
    this.playFootstep = playFootstep;
  }

  syncRainGain() {
    if (!this.core.ctx || !this.rainGain || !this.rainFilter) return;
    const now = this.core.ctx.currentTime;
    const targetVol = this.isRaining
      ? this.core.effectiveAmbienceVol(this.isIndoors ? 0.075 : 0.18)
      : this.isSnowing
      ? this.core.effectiveAmbienceVol(this.isIndoors ? 0.03 : 0.08)
      : 0.0001;
    this.rainGain.gain.setTargetAtTime(Math.max(0.0001, targetVol), now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(
      this.isSnowing ? (this.isIndoors ? 260 : 420) : this.isIndoors ? 480 : 980,
      now,
      0.3
    );
  }

  private ensureRainLoop() {
    if (this.rainSource || !this.core.ctx || this.core.ctx.state !== 'running') return;
    const src = this.core.ctx.createBufferSource();
    src.buffer = this.core.getNoiseBuffer(this.core.ctx);
    src.loop = true;
    const flt = this.core.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1150;
    flt.Q.value = 0.65;
    const gain = this.core.ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.core.getDestNode('ambience')!);
    src.start();
    this.rainSource = src;
    this.rainFilter = flt;
    this.rainGain = gain;
  }

  /** Called every animation frame from main loop for dynamic weather/time ambience & walking footsteps */
  update(
    dt: number,
    timeOfDay: number,
    weather: 'sunny' | 'rain' | 'snow',
    isWalking: boolean,
    isIndoors: boolean,
    surface: FootstepSurface,
    moveSpeedRatio = 1,
    timeSpeed = 1
  ) {
    this.timeOfDay = timeOfDay;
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

    if (!this.core.ctx || this.core.ctx.state !== 'running' || this.core.settings.muted) return;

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
      if (timeOfDay >= 12.0) {
        this.breezeCooldown -= dt;
        if (this.breezeCooldown <= 0) {
          this.breezeCooldown = 14 + Math.random() * 12;
          this.playSoftBreeze();
        }
      }
    } else if (timeOfDay >= 16.5 && timeOfDay < 18.5 && !isIndoors) {
      // Cozy Indonesian golden-hour / senja ambience: gentle cicadas (tonggeret), returning birds, & street vendor bell
      this.cicadaCooldown -= dt;
      if (this.cicadaCooldown <= 0) {
        this.cicadaCooldown = 6.5 + Math.random() * 6.0;
        this.playCicadaHum();
      }
      this.birdCooldown -= dt;
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 10.0 + Math.random() * 9.0;
        this.playBirdChirp();
      }
      this.vendorBellCooldown -= dt;
      if (this.vendorBellCooldown <= 0) {
        this.vendorBellCooldown = 26 + Math.random() * 20;
        this.playStreetVendorBell();
      }
      this.breezeCooldown -= dt;
      if (this.breezeCooldown <= 0) {
        this.breezeCooldown = 12 + Math.random() * 10;
        this.playSoftBreeze();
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

  /** Soft, natural passing-vehicle tire & wind whoosh synced with 3D street vehicles (no harsh buzz!) */
  updateTraffic(
    dt: number,
    nearRoad: boolean,
    passingVehicle?: { kind: 'motor' | 'car'; proximity: number } | null
  ) {
    if (!nearRoad || !this.core.ctx || this.core.ctx.state !== 'running' || this.core.settings.muted) return;
    this.trafficCooldown -= dt;
    if (this.trafficCooldown <= 0 && passingVehicle) {
      this.trafficCooldown = passingVehicle.kind === 'motor' ? 2.4 + Math.random() * 1.2 : 2.8 + Math.random() * 1.4;
      const vol = Math.min(1, passingVehicle.proximity * 0.75);
      if (passingVehicle.kind === 'motor') {
        // Gentle scooter purr + light wind whoosh (triangle + filtered air noise, zero harsh sawtooth)
        const fStart = 210 + Math.random() * 35;
        this.core.tone(fStart, 0.72, 'triangle', 0.032 * vol, 0, fStart * 0.72, true, 520);
        this.core.noiseBurst(0.65, 0.055 * vol, 'bandpass', 540, 1.1, 0.03, true);
      } else {
        // Smooth car tire-on-asphalt whoosh + subtle low hum (no buzzy sawtooth!)
        const fStart = 112 + Math.random() * 16;
        this.core.tone(fStart, 0.95, 'sine', 0.034 * vol, 0, fStart * 0.8, true, 220);
        this.core.noiseBurst(0.95, 0.08 * vol, 'bandpass', 360, 0.7, 0.02, true);
        this.core.noiseBurst(0.85, 0.045 * vol, 'lowpass', 280, 0.6, 0.05, true);
      }
    }
  }

  /** Forget rain nodes after their AudioContext was closed. */
  resetNodes() {
    this.rainSource = null;
    this.rainFilter = null;
    this.rainGain = null;
  }

  /** Realistic FM-synthesized Indonesian neighborhood songbird (burung gereja / kutilang) — stereo panned & independent of BGM mute */
  private playBirdChirp() {
    const volScale = this.core.effectiveAmbienceVol(0.022);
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
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.25);
    const hits = [0, 0.17, 0.34, 0.68, 0.85];
    for (const d of hits) {
      this.core.tone(2480 + Math.random() * 60, 0.085, 'sine', 0.016, d, 2420, false, 3200, 'ambience', pan);
      this.core.tone(4960, 0.045, 'triangle', 0.007, d, 4880, false, 5400, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian night patrol bamboo kentongan ("tok-tok-tok") */
  private playKentongan() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.55;
    const hits = [0, 0.24, 0.48];
    for (const d of hits) {
      this.core.tone(360, 0.09, 'triangle', 0.022, d, 290, false, 750, 'ambience', pan);
    }
  }

  /** Soft distant Indonesian morning rooster crow (kukuruyuk!) */
  private playRoosterCrow() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.6;
    this.core.tone(540, 0.14, 'sawtooth', 0.022, 0, 620, false, 1400, 'ambience', pan);
    this.core.tone(680, 0.13, 'sawtooth', 0.025, 0.16, 760, false, 1500, 'ambience', pan);
    this.core.tone(720, 0.12, 'sawtooth', 0.024, 0.31, 660, false, 1400, 'ambience', pan);
    this.core.tone(860, 0.52, 'sawtooth', 0.028, 0.45, 580, false, 1550, 'ambience', pan);
  }

  private playCricketChirp() {
    const f = 3850 + Math.random() * 250;
    const pan = (Math.random() * 2 - 1) * 0.6;
    for (let i = 0; i < 3; i++) {
      this.core.tone(f, 0.045, 'sine', 0.018, i * 0.075, f * 0.98, false, undefined, 'ambience', pan);
    }
  }

  /** Soft Indonesian dusk cicada / tonggeret hum during golden hour (16:30–18:30) */
  private playCicadaHum() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.65;
    const base = 4200 + Math.random() * 320;
    this.core.tone(base, 0.95, 'sine', 0.011, 0, base * 0.99, false, 4800, 'ambience', pan);
    this.core.tone(base * 1.012, 0.9, 'sine', 0.008, 0.04, base * 1.005, false, 4800, 'ambience', pan);
  }

  /** Soft distant afternoon street-vendor handbell (es podeng / tahu bulat / kue putu vibe) */
  private playStreetVendorBell() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.25);
    const hits = [0, 0.22, 0.44];
    for (let i = 0; i < hits.length; i++) {
      const f = i === 1 ? 1567.98 : 1318.51; // E6 - G6 - E6 gentle bell
      this.core.tone(f, 0.18, 'sine', 0.013, hits[i], f * 0.995, false, 2400, 'ambience', pan);
      this.core.tone(f * 2, 0.09, 'triangle', 0.005, hits[i], f * 1.99, false, 4200, 'ambience', pan);
    }
  }

  /** Gentle warm yard breeze rustling through trees */
  private playSoftBreeze() {
    if (!this.core.ctx || this.core.settings.muted) return;
    const pan = (Math.random() * 2 - 1) * 0.4;
    this.core.noiseBurst(1.6, 0.022, 'bandpass', 520, 1.2, 0, false, 'ambience', pan);
  }

  private playSoftThunder() {
    const pan = (Math.random() * 2 - 1) * 0.45;
    // Crisp 1–3 kHz upper crack audible on phone speakers, followed by warm deep rumble!
    this.core.noiseBurst(0.11, 0.1, 'bandpass', 1900, 1.4, 0, false, 'ambience', pan);
    this.core.noiseBurst(0.32, 0.09, 'bandpass', 900, 0.9, 0.06, false, 'ambience', pan);
    this.core.noiseBurst(1.9, 0.16, 'lowpass', 180, 0.8, 0.1, false, 'ambience', pan);
    this.core.tone(68, 1.4, 'sine', 0.045, 0.14, 38, false, 150, 'ambience', pan);
  }
}
