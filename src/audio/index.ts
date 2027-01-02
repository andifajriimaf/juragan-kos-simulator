import { AudioCore, type AudioBackgroundSource, type AudioSettings, type FootstepSurface } from './core.ts';
import { AmbiencePlayer, type AmbienceZone } from './ambience.ts';
import { BgmPlayer } from './bgm.ts';
import { SoundEffects, type NotificationSfxLevel } from './effects.ts';

export type { AudioSettings, FootstepSurface } from './core.ts';
export type { AmbienceZone } from './ambience.ts';
export type { NotificationSfxLevel } from './effects.ts';

/**
 * Game-wide audio facade: one-shot effects plus music, ambience, settings and lifecycle.
 * Menyusun `SoundEffects` lewat komposisi (bukan `extends`) agar tidak melanggar LSP:
 * facade hanya meneruskan method yang memang dipakai pemanggil.
 */
class SoundEngine {
  private readonly core: AudioCore;
  private readonly effects: SoundEffects;
  private readonly ambience: AmbiencePlayer;
  private readonly bgm: BgmPlayer;

  constructor() {
    this.core = new AudioCore();
    this.effects = new SoundEffects(this.core);
    this.ambience = new AmbiencePlayer(this.core, (surface) => this.playFootstep(surface));
    this.bgm = new BgmPlayer(this.core, this.ambience);
  }

  // ── Efek satu-kali (delegasi ke SoundEffects) ──────────────────────────
  playFootstep(surface: FootstepSurface = 'tile') {
    this.effects.playFootstep(surface);
  }

  playCatPurr() {
    this.effects.playCatPurr();
  }

  playKnock() {
    this.effects.playKnock();
  }

  playSwitch(on: boolean) {
    this.effects.playSwitch(on);
  }

  playWhatsapp() {
    this.effects.playWhatsapp();
  }

  playNpcVoice(gender: 'male' | 'female' = 'male', mood: 'happy' | 'angry' | 'neutral' = 'neutral') {
    this.effects.playNpcVoice(gender, mood);
  }

  playLaundryWash() {
    this.effects.playLaundryWash();
  }

  updateMusic(dt: number, day: number, chapters: number, moving: boolean) {
    this.bgm.arrangement.update(dt, day, chapters, moving);
  }

  playReward(kind: 'rent' | 'fish' | 'trophy') {
    this.effects.playReward(kind);
  }

  playCash() {
    this.effects.playCash();
  }

  playClick() {
    this.effects.playClick();
  }

  playDoor(open: boolean) {
    this.effects.playDoor(open);
  }

  playSweep() {
    this.effects.playSweep();
  }

  playRepair() {
    this.effects.playRepair();
  }

  playHorn(kind: 'car' | 'motor' = 'car') {
    this.effects.playHorn(kind);
  }

  playSizzle(kind: 'fry' | 'fan' = 'fry') {
    this.effects.playSizzle(kind);
  }

  playAlert() {
    this.effects.playAlert();
  }

  /** Bunyi notifikasi antrean sesuai tingkatnya (sukses/info/peringatan/mendesak/kritis/pencapaian). */
  playNotification(level: NotificationSfxLevel = 'info') {
    this.effects.playNotification(level);
  }

  playCheer() {
    this.effects.playCheer();
  }

  playLevelUp() {
    this.effects.playLevelUp();
  }

  playWaterPlant() {
    this.effects.playWaterPlant();
  }

  playSplash() {
    this.effects.playSplash();
  }

  playShippingBox() {
    this.effects.playShippingBox();
  }

  playHarvestPop() {
    this.effects.playHarvestPop();
  }

  playLaundryDone() {
    this.effects.playLaundryDone();
  }

  playThunder(distance = 0.5, pan = 0) {
    this.effects.playThunder(distance, pan);
  }

  playWindChime(volume = 1) {
    this.effects.playWindChime(volume);
  }

  playClockTick(volume = 1) {
    this.effects.playClockTick(volume);
  }

  playBell() {
    this.effects.playBell();
  }

  playPlace() {
    this.effects.playPlace();
  }

  playReelTick(progress01 = 0.5) {
    this.effects.playReelTick(progress01);
  }

  playFishEscape() {
    this.effects.playFishEscape();
  }

  playMorningChime() {
    this.effects.playMorningChime();
  }

  playZoneTransition() {
    this.effects.playZoneTransition();
  }

  playComboStep(combo = 1) {
    this.effects.playComboStep(combo);
  }

  // ── Pengaturan, BGM, ambience, lifecycle ────────────────────────────────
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

  /** Duck BGM singkat (~0.4 dtk) untuk transisi zona yang lembut */
  public pulseZoneCrossfade(durationMs = 400) {
    this.core.pulseZoneCrossfade(durationMs);
  }

  /** Called every animation frame from main loop for dynamic weather/time ambience & walking footsteps */
  public updateAmbience(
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
    this.ambience.update(dt, timeOfDay, weather, isWalking, isIndoors, surface, moveSpeedRatio, timeSpeed, zone);
  }

  public updateTrafficAudio(
    dt: number,
    nearRoad: boolean,
    passingVehicle?: { kind: 'motor' | 'car'; proximity: number } | null
  ) {
    this.ambience.updateTraffic(dt, nearRoad, passingVehicle);
  }

  private menuStarted = false;

  // Buka AudioContext dalam gesture yang juga mengaktifkan suara film.
  public unlockOpeningAudio(): void {
    try { this.core.ensure(); } catch { /* Perangkat tanpa Web Audio tetap dapat bermain. */ }
  }

  public startMenuMusic(): void {
    if (this.menuStarted) return;
    try {
      if (!this.core.ensure()) return;
      this.core.fadeInMenuMusic();
      this.bgm.start();
      this.menuStarted = true;
    } catch { /* Coba lagi pada interaksi berikutnya. */ }
  }

  public setLoadingKos(active: boolean) {
    this.bgm.setLoadingKos(active);
  }

  /** Short in-engine score. The game AudioContext handles mute and native backgrounding. */
  public playHomecoming(getOffset: () => number): () => void {
    const { master, bgm, muted } = this.settings;
    if (muted || !master || !bgm) return () => {};
    const ctx = this.core.ensure();
    const dest = this.core.getDestNode('bgm');
    if (!ctx || !dest) return () => {};
    const abort = new AbortController();
    const gain = ctx.createGain();
    gain.gain.value = master * bgm;
    const source = ctx.createBufferSource();
    const stop = () => {
      if (abort.signal.aborted) return;
      abort.abort();
      source.onended = null;
      if (source.buffer) source.stop();
      source.disconnect();
      gain.disconnect();
      this.bgm.setCinematic(false);
    };
    void fetch('./intro/pulang-v2.mp3', {signal: abort.signal})
      .then(res => res.arrayBuffer()).then(data => ctx.decodeAudioData(data)).then(buffer => {
        if (abort.signal.aborted) return;
        const offset = getOffset();
        if (offset >= buffer.duration) return;
        source.buffer = buffer;
        source.connect(gain).connect(dest);
        source.onended = stop;
        this.bgm.setCinematic(true);
        source.start(0, offset);
      }).catch(stop);
    return stop;
  }

  public startBgm() {
    this.bgm.start();
  }

  public setGamePaused(paused: boolean) {
    this.bgm.setGamePaused(paused);
  }

  public pauseForBackground(source: AudioBackgroundSource = 'native') {
    this.bgm.pauseForBackground(source);
  }

  public resumeFromBackground(source: AudioBackgroundSource = 'native') {
    this.bgm.resumeFromBackground(source);
  }

  /** Bersihkan timer & AudioContext saat halaman benar-benar ditutup. */
  public dispose() {
    this.menuStarted = false;
    this.bgm.dispose();
    this.core.dispose();
    this.ambience.resetNodes();
  }
}

export const sfx = new SoundEngine();
