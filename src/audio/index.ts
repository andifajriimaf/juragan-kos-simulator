import { AudioCore, type AudioSettings, type FootstepSurface } from './core.ts';
import { AmbiencePlayer } from './ambience.ts';
import { BgmPlayer } from './bgm.ts';
import { SoundEffects } from './effects.ts';

export type { AudioSettings, FootstepSurface } from './core.ts';

/** Game-wide audio facade: one-shot effects plus music, ambience, settings and lifecycle. */
class SoundEngine extends SoundEffects {
  private readonly ambience: AmbiencePlayer;
  private readonly bgm: BgmPlayer;

  constructor() {
    super(new AudioCore());
    this.ambience = new AmbiencePlayer(this.core, (surface) => this.playFootstep(surface));
    this.bgm = new BgmPlayer(this.core, this.ambience);
  }

  public get settings(): AudioSettings {
    return this.core.settings;
  }

  public updateSettings(patch: Partial<AudioSettings>) {
    this.core.updateSettings(patch);
    this.ambience.syncRainGain();
  }

  /** Smoothly duck BGM by ~6 dB while dialogs, phone, or modals are open */
  public setDucking(ducked: boolean) {
    this.core.setDucking(ducked);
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
    this.ambience.update(dt, timeOfDay, weather, isWalking, isIndoors, surface, moveSpeedRatio, timeSpeed);
  }

  public updateTrafficAudio(
    dt: number,
    nearRoad: boolean,
    passingVehicle?: { kind: 'motor' | 'car'; proximity: number } | null
  ) {
    this.ambience.updateTraffic(dt, nearRoad, passingVehicle);
  }

  public startBgm() {
    this.bgm.start();
  }

  public setGamePaused(paused: boolean) {
    this.bgm.setGamePaused(paused);
  }

  public pauseForBackground() {
    this.bgm.pauseForBackground();
  }

  public resumeFromBackground() {
    this.bgm.resumeFromBackground();
  }

  /** Bersihkan timer & AudioContext saat halaman benar-benar ditutup. */
  public dispose() {
    this.bgm.dispose();
    this.core.dispose();
    this.ambience.resetNodes();
  }
}

export const sfx = new SoundEngine();
