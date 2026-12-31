import { boundedSimulationDelta, movementStepCount } from '../game/core/simulationTiming';
import * as THREE from 'three';
import { AABB } from '../world/KosWorld';
import { GameState, type CameraDistancePreset } from '../types';
import { buildDepartureWaypoints, clampWalkArea } from '../world/walkArea';
import { LaundryCamera } from './laundryCamera';
import { computeDesiredCamera, isInsideLaundryArea, type CameraMode, type CameraPose, type LaundryCamView } from './camera';
import { cameraPresetZoom } from './cameraPresets';
import {
  beginPhotoCamera,
  computePhotoCameraPose,
  createPhotoCameraState,
  orbitPhotoCamera as orbitPhotoCam,
  panPhotoCamera as panPhotoCam,
  raisePhotoCamera as raisePhotoCam,
  zoomPhotoCamera as zoomPhotoCam,
  type PhotoCameraState,
} from './photoCamera';
import { targetGroundY } from './floorGuards';
import { SafePlayerPosition } from './safePlayerPosition';
import { bindDesktopInput } from './desktopInput';
import { bindTouchInput, type TouchInputHandle } from './touchInput';
import { CinematicOrbit } from './cinematicOrbit';
import {
  advanceDepartureWalk,
  applyPlayerMovement,
  computeManualMoveVelocity,
  type MoveVelocity,
} from './playerMovement';
import {
  createSeatTransitionState,
  startSeatTransition,
  stepSeatTransition,
  stopSeatTransition,
  type SeatPose,
  type SeatTransitionState,
} from './seatTransition';

export type { CameraMode } from './camera';

/** Durasi animasi duduk dari berdiri sampai mendarat di kursi (detik). */
const SEAT_DOWN_DURATION_SEC = 0.42;

export class PlayerControls {
  public camera: THREE.PerspectiveCamera;
  public playerPos = new THREE.Vector3(0, 0, 2.8);
  public cameraMode: CameraMode = 'isometric';
  public yaw = 0; // used in third_person mode
  public pitch = -0.22;
  public enabled = false;
  public isoZoom = 1.0; // 0.55 (close) .. 1.55 (wide)
  public isoYaw = Math.atan2(7.2, 9.4); // 360° orbitable camera yaw
  public isoPitch = 0.66; // 0.36 (low) .. 1.12 (high)
  public wasDragging = false; // true after drag so click-to-walk doesn't fire accidentally
  private readonly laundryOrbit = new LaundryCamera();
  get laundryCamView() { return this.laundryOrbit.view; }
  set laundryCamView(value: LaundryCamView) {
    if (value === 'overview' && this.cameraMode === 'third_person') {
      this.cameraMode = 'isometric';
      this.applyFovForMode();
    }
    this.laundryOrbit.view = value;
  }

  get movementYaw() {
    return this.laundryOrbit.active
      ? Math.atan2(this.smoothCamPos.x - this.smoothLookTarget.x, this.smoothCamPos.z - this.smoothLookTarget.z)
      : this.isoYaw;
  }
  /** Target auto-align kamera (dibaca/ditulis oleh `./cameraAutoAlign.ts`). */
  public autoYawTarget: number | null = null;
  public autoPitchTarget: number | null = null;
  /** Preset jarak kamera aktif (dekat/sedang/lebar); jaraknya meluncur halus ke target. */
  public cameraPreset: CameraDistancePreset = 'sedang';
  public customWalkBounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number } | null = null;
  public customGroundY: ((x: number, z: number) => number) | null = null;
  private zoomTarget: number | null = null;
  /** State kamera bebas Mode Foto (orbit/zoom/geser). */
  public readonly photo: PhotoCameraState = createPhotoCameraState();

  private playerRoot: THREE.Group;
  public readonly onWalkState: (walking: boolean) => void;
  public readonly keys = new Set<string>();
  private domElement: HTMLElement;

  public charFacingYaw = Math.PI;
  private smoothCamPos = new THREE.Vector3(7.5, 9.5, 12.2);
  private smoothLookTarget = new THREE.Vector3(0, 1.0, 2.0);
  /** Sorotan kamera sinematik saat konstruksi (logikanya di `./cinematicOrbit.ts`). */
  private readonly cinematic = new CinematicOrbit();
  public walkTarget: THREE.Vector3 | null = null;

  // Touch joystick & look state (iOS / Android)
  public joyX = 0;
  public joyY = 0;
  private isTouchDevice = false;

  public isSitting = false;
  public isSprinting = false;
  public sprintLocked = false;
  public canSprint = true;
  /** Kunci gerak sementara (misal selama animasi menyapu sampah). */
  public movementLocked = false;
  public departureWaypoints: { x: number; z: number }[] = [];
  public onDepartureDone: (() => void) | null = null;
  public lastTrafficWarnTime = -10;
  public readonly playerRadius = 0.3;
  public readonly moveSpeed = 4.6;
  private readonly safePosition = new SafePlayerPosition();
  private inputAbort = new AbortController();
  /** Handle reset state sentuhan (joystick/orbit/pinch) saat menu dibuka atau app kembali aktif. */
  private touchInput: TouchInputHandle | null = null;
  /** Vektor kecepatan scratch untuk logika gerak (tanpa alokasi per frame). */
  private readonly moveVec: MoveVelocity = { vx: 0, vz: 0, movingSpeed: 0 };
  /** Animasi duduk halus ke dudukan (kursi meja dll.) — pose scratch, tanpa alokasi per frame. */
  private readonly seatTransition: SeatTransitionState = createSeatTransitionState();
  private readonly seatPose: SeatPose = { x: 0, y: 0, z: 0, yaw: 0 };

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    playerRoot: THREE.Group,
    onWalkState: (walking: boolean) => void
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.playerRoot = playerRoot;
    this.onWalkState = onWalkState;

    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this.applyFovForMode();
    bindDesktopInput(this, this.domElement, this.keys, this.inputAbort.signal);
    this.touchInput = bindTouchInput(this, this.domElement, this.inputAbort.signal);
    this.syncCameraImmediate();
  }

  /** Releases all keyboard, mouse, and touch listeners attached by PlayerControls. */
  public dispose(): void {
    this.inputAbort.abort();
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.walkTarget = null;
    this.photo.active = false;
    this.enabled = false;
  }

  public standUp() {
    this.standUpForward();
  }

  private standUpForward() {
    if (!this.isSitting) return;
    this.isSitting = false;
    stopSeatTransition(this.seatTransition);
    // If seated inside Gazebo Taman, step cleanly onto the yard right outside its east entrance (never trapped inside gazebo collider)
    if (this.playerPos.x >= -6.4 && this.playerPos.x <= -3.9 && this.playerPos.z >= 1.55 && this.playerPos.z <= 4.05) {
      this.playerPos.set(-3.55, 0, 2.8);
      return;
    }
    // Step cleanly off the FRONT of the bench/chair along facing direction so Juragan NEVER gets pushed behind the backrest!
    this.playerPos.x += Math.sin(this.charFacingYaw) * 0.85;
    this.playerPos.z += Math.cos(this.charFacingYaw) * 0.85;
  }

  /** Apakah lahan Blok B & lahan Laundry sebelah kanan sudah aktif; disinkronkan dari `update(state)` tiap frame. */
  public hasBlockB = false;
  public hasLaundryLot = false;

  public setWalkTarget(x: number, z: number) {
    this.standUpForward();
    const target = this.customWalkBounds
      ? {
          x: Math.max(this.customWalkBounds.minX, Math.min(this.customWalkBounds.maxX, x)),
          z: Math.max(this.customWalkBounds.minZ, Math.min(this.customWalkBounds.maxZ, z)),
        }
      : clampWalkArea(x, z, this.hasBlockB, this.hasLaundryLot);
    if (this.walkTarget) this.walkTarget.set(target.x, 0, target.z);
    else this.walkTarget = new THREE.Vector3(target.x, 0, target.z);
  }

  /** Duduk dengan animasi singkat: badan meluncur ke dudukan sambil pose duduk rig menyusul. */
  public sitDownAt(x: number, y: number, z: number, facingYaw: number) {
    this.walkTarget = null;
    this.sprintLocked = false;
    this.isSitting = true;
    startSeatTransition(
      this.seatTransition,
      this.playerPos,
      this.charFacingYaw,
      { x, y, z, yaw: facingYaw },
      SEAT_DOWN_DURATION_SEC
    );
  }

  /** Berdiri dari dudukan lalu langsung ke titik pijakan tertentu (mis. bangkit dari kursi meja). */
  public standUpAt(x: number, y: number, z: number, facingYaw = this.charFacingYaw) {
    stopSeatTransition(this.seatTransition);
    this.isSitting = false;
    this.walkTarget = null;
    this.playerPos.set(x, y, z);
    this.charFacingYaw = facingYaw;
  }

  public teleportTo(x: number, y: number, z: number, facingYaw?: number) {
    stopSeatTransition(this.seatTransition);
    this.isSitting = false;
    this.walkTarget = null;
    this.playerPos.set(x, y, z);
    if (facingYaw !== undefined) this.charFacingYaw = facingYaw;
    this.syncCameraImmediate();
  }

  /** Mulai sorotan kamera sinematik (orbit lembut mengelilingi bangunan selama konstruksi). */
  public startCinematicOrbit(
    targetX: number,
    targetY: number,
    targetZ: number,
    radius: number,
    height: number,
    duration: number,
  ): void {
    this.walkTarget = null;
    if (this.steadyCamera()) return;
    this.cinematic.start(targetX, targetY, targetZ, radius, height, duration);
  }

  /** Hentikan sorotan kamera sinematik dan kembalikan kamera secara halus ke pemain. */
  public stopCinematicOrbit(): void {
    this.cinematic.stop();
  }

  public isCinematicActive(): boolean {
    return this.cinematic.isActive();
  }

  public startDepartureWalk(onDone: () => void) {
    this.standUpForward();
    this.walkTarget = null;
    this.enabled = false;
    this.departureWaypoints = buildDepartureWaypoints(
      this.playerPos.x,
      this.playerPos.y,
      this.playerPos.z
    );
    this.onDepartureDone = onDone;
  }

  public toggleSprintLock(): boolean {
    if (!this.canSprint && !this.sprintLocked) return false;
    this.sprintLocked = !this.sprintLocked;
    if (this.sprintLocked) {
      this.walkTarget = null;
    } else {
      this.isSprinting = false;
    }
    return this.sprintLocked;
  }

  /** Pasang Juragan berdiri di titik bangun (mis. samping kasur) & aktifkan kembali kontrol. */
  public resetStandingAt(x: number, y: number, z: number, facingYaw: number) {
    stopSeatTransition(this.seatTransition);
    this.isSitting = false;
    this.isSprinting = false;
    this.sprintLocked = false;
    this.walkTarget = null;
    this.departureWaypoints = [];
    this.onDepartureDone = null;
    this.keys.clear();
    this.enabled = true;
    this.playerPos.set(x, y, z);
    this.charFacingYaw = facingYaw;
    this.syncCameraImmediate();
  }

  /** Satu-satunya jalan mengubah status gerak dari luar kelas; kunci, walk target & joystick tertahan dibuang saat dimatikan. */
  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.isSprinting = false;
      // Menu/modal/HP dibuka: hentikan tap-to-walk & state sentuhan agar karakter tidak lanjut berjalan setelah ditutup.
      this.walkTarget = null;
      this.touchInput?.reset();
    }
  }

  /** Reset seluruh input gerak/sentuhan (dipakai saat app kembali dari background). */
  public resetInputState(): void {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.isSprinting = false;
    this.walkTarget = null;
    this.touchInput?.reset();
  }

  public isInputActive(): boolean {
    return (
      this.keys.size > 0 ||
      Math.abs(this.joyX) > 0.05 ||
      Math.abs(this.joyY) > 0.05 ||
      this.walkTarget !== null
    );
  }

  public clearKeys() {
    this.keys.clear();
    this.isSprinting = false;
    this.sprintLocked = false;
  }

  public clearWalkTarget() {
    this.walkTarget = null;
  }

  public setAutoCameraYaw(targetYaw: number, targetPitch?: number) {
    this.autoYawTarget = targetYaw;
    if (targetPitch !== undefined) this.autoPitchTarget = targetPitch;
  }

  public zoomIn() {
    this.zoomTarget = null;
    this.isoZoom = Math.max(0.38, this.isoZoom - 0.16);
  }

  public zoomOut() {
    this.zoomTarget = null;
    this.isoZoom = Math.min(1.85, this.isoZoom + 0.16);
  }

  /** Pilih preset jarak kamera; `instant` dipakai saat memuat save supaya langsung pas. */
  public setCameraPreset(preset: CameraDistancePreset, instant = false): void {
    this.cameraPreset = preset;
    const zoom = cameraPresetZoom(preset);
    if (instant) {
      this.zoomTarget = null;
      this.isoZoom = zoom;
      return;
    }
    this.zoomTarget = zoom;
  }

  /** Zoom manual (gulir/cubit) mengalahkan peluncuran preset yang sedang berjalan. */
  public clearZoomTarget(): void {
    this.zoomTarget = null;
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'isometric' ? 'third_person' : 'isometric';
    this.applyFovForMode();
    this.syncCameraImmediate();
    return this.cameraMode;
  }

  /** Apakah kamera bebas Mode Foto sedang aktif. */
  public get photoMode(): boolean {
    return this.photo.active;
  }

  /**
   * Masuk Mode Foto: kamera bebas (orbit/zoom/geser) mulai dari pose kamera
   * saat ini supaya tampilan tidak melompat. Pemain diam beku di tempatnya.
   */
  public enterPhotoMode(): void {
    if (this.photo.active) return;
    this.cancelAutoCamera();
    this.walkTarget = null;
    this.isSprinting = false;
    this.departureWaypoints = [];
    this.joyX = 0;
    this.joyY = 0;
    this.keys.clear();
    this.enabled = true;
    beginPhotoCamera(
      this.photo,
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      this.smoothLookTarget.x,
      this.smoothLookTarget.y,
      this.smoothLookTarget.z
    );
    this.applyPhotoPose();
    this.onWalkState(false);
  }

  /** Keluar Mode Foto: kamera kembali halus ke Juragan pada update berikutnya. */
  public exitPhotoMode(): void {
    if (!this.photo.active) return;
    this.photo.active = false;
    this.keys.clear();
  }

  /** Mode Foto: putar orbit kamera bebas (dari drag mouse / sentuhan). */
  public photoOrbit(dYaw: number, dPitch: number): void {
    if (!this.photo.active) return;
    orbitPhotoCam(this.photo, dYaw, dPitch);
    this.applyPhotoPose();
  }

  /** Mode Foto: zoom jarak kamera (faktor > 1 menjauh, < 1 mendekat). */
  public photoZoom(factor: number): void {
    if (!this.photo.active) return;
    zoomPhotoCam(this.photo, factor);
    this.applyPhotoPose();
  }

  /** Mode Foto: geser titik fokus sejauh seretan jari (piksel layar). */
  public photoPanPixels(dxPx: number, dyPx: number): void {
    if (!this.photo.active) return;
    const scale = this.photo.dist * 0.0022;
    panPhotoCam(this.photo, -dxPx * scale, dyPx * scale);
    this.applyPhotoPose();
  }

  private applyPhotoPose(): void {
    computePhotoCameraPose(this.photo, this.smoothCamPos, this.smoothLookTarget);
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);
  }

  private applyFovForMode() {
    this.camera.fov = this.cameraMode === 'isometric' ? 35 : 58;
    this.camera.updateProjectionMatrix();
  }

  public showTouchControlsIfMobile() {
    const tc = document.getElementById('touch-controls');
    if (tc && this.isTouchDevice) {
      tc.classList.remove('hidden');
    }
  }

  public releasePointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  /** Stop easing toward a `setAutoCameraYaw` target (the player took manual control). */
  public cancelAutoCamera() {
    this.autoYawTarget = null;
    this.autoPitchTarget = null;
  }

  public setJoystick(x: number, y: number) {
    this.joyX = x;
    this.joyY = y;
  }

  public isInsideLaundry(state?: GameState): boolean {
    return !this.customWalkBounds && isInsideLaundryArea(this.playerPos, state);
  }

  private readonly _desiredCam: CameraPose = {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };

  private computeDesiredCamera(state?: GameState, dt = 0): CameraPose {
    const inside = this.isInsideLaundry(state);
    if (state) {
      this.laundryOrbit.update(this, this.cameraMode === 'isometric' && inside,
        Boolean(state.upgrades.laundry_mewah), dt);
    }
    if (this.cameraMode === 'isometric' && this.laundryOrbit.active) return this.laundryOrbit.pose(this, this._desiredCam);
    return computeDesiredCamera(this, inside, this._desiredCam);
  }

  public syncCameraImmediate(state?: GameState) {
    this.safePosition.recoverInvalid(this.playerPos, this.customWalkBounds);
    this.safePosition.reset(this.playerPos, this.customWalkBounds);
    const { pos, look } = this.computeDesiredCamera(state);
    this.smoothCamPos.copy(pos);
    this.smoothLookTarget.copy(look);
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }

  public update(
    dt: number,
    elapsed: number,
    colliders: AABB[],
    state: GameState,
    isTrafficBlocking?: (x: number, z: number) => boolean,
    onTrafficWarning?: () => void
  ) {
    const seconds = boundedSimulationDelta(dt);
    const steps = movementStepCount(seconds);
    const step = seconds / steps;
    for (let i = 0; i < steps; i++) {
      this.stepMovement(step, elapsed - seconds + step * (i + 1), colliders, state, isTrafficBlocking, onTrafficWarning);
    }
  }

  private stepMovement(
    dt: number, elapsed: number, colliders: AABB[], state: GameState,
    isTrafficBlocking?: (x: number, z: number) => boolean,
    onTrafficWarning?: () => void,
  ): void {
    if (this.safePosition.recoverInvalid(this.playerPos, this.customWalkBounds)) this.resetInputState();
    this.moveVec.vx = 0;
    this.moveVec.vz = 0;
    this.moveVec.movingSpeed = 0;
    // Sinkronkan tiap frame (bukan hanya saat bergerak!) supaya tap-to-walk pertama setelah
    // memuat save atau membeli Lahan Blok B sudah memakai batas area yang benar.
    this.hasBlockB = Boolean(state.upgrades.lahan_baru);
    this.hasLaundryLot = Boolean(state.upgrades.lahan_baru && state.sideBusiness === 'laundry' && state.upgrades.laundry_mewah);

    if (this.photo.active) {
      this.updatePhotoCamera(dt);
      return;
    }

    if (this.seatTransition.active) {
      // Animasi duduk: badan meluncur ke dudukan tanpa dipotong input gerak sesaat.
      this.walkTarget = null;
      this.isSprinting = false;
      this.moveVec.movingSpeed = 0;
      stepSeatTransition(this.seatTransition, dt, this.seatPose);
      this.playerPos.set(this.seatPose.x, this.seatPose.y, this.seatPose.z);
      this.charFacingYaw = this.seatPose.yaw;
    } else if (this.departureWaypoints.length > 0) {
      if (advanceDepartureWalk(this, dt, this.moveVec)) return;
    } else if (this.movementLocked) {
      this.walkTarget = null;
      this.isSprinting = false;
      this.onWalkState(false);
    } else if (this.enabled) {
      const move = computeManualMoveVelocity(this, dt, state, this.moveVec);
      applyPlayerMovement(
        this,
        dt,
        elapsed,
        colliders,
        state,
        move.vx,
        move.vz,
        move.movingSpeed,
        isTrafficBlocking,
        onTrafficWarning
      );
    }
    if (this.enabled && !this.movementLocked && !this.isSitting && !this.seatTransition.active && !this.departureWaypoints.length &&
      this.safePosition.check(this.playerPos, this.customWalkBounds, colliders, state, this.playerRadius, dt)) {
      this.resetInputState();
      this.moveVec.movingSpeed = 0;
    }
    this.syncPlayerGroundAndCamera(dt, state, this.moveVec.movingSpeed);
  }

  /** Luncurkan isoZoom ke target preset dengan halus (hanya angka, tanpa alokasi). */
  private tweenZoom(dt: number): void {
    const target = this.zoomTarget;
    if (target === null) return;
    const diff = target - this.isoZoom;
    if (Math.abs(diff) < 0.004) {
      this.isoZoom = target;
      this.zoomTarget = null;
      return;
    }
    this.isoZoom += diff * Math.min(1, dt * 6.5);
  }

  /** Mode Foto: geser/naik-turunkan titik fokus lewat WASD + Q/E (pemain tetap beku). */
  private updatePhotoCamera(dt: number): void {
    let right = 0;
    let forward = 0;
    let lift = 0;
    if (this.enabled) {
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
      if (this.keys.has('KeyE') || this.keys.has('Space')) lift += 1;
      if (this.keys.has('KeyQ')) lift -= 1;
    }
    this.onWalkState(false);
    if (right === 0 && forward === 0 && lift === 0) return;
    const step = Math.max(3.5, this.photo.dist * 0.85) * dt;
    if (right !== 0 || forward !== 0) panPhotoCam(this.photo, right * step, forward * step);
    if (lift !== 0) raisePhotoCam(this.photo, lift * step * 0.6);
    this.applyPhotoPose();
  }

  private steadyCamera(): boolean {
    return typeof document !== 'undefined' && document.body?.classList.contains('steady-camera') === true;
  }

  private syncPlayerGroundAndCamera(dt: number, state: GameState, movingSpeed: number): void {
    this.tweenZoom(dt);
    this.onWalkState(movingSpeed > 0.05);
    const groundY = this.customGroundY
      ? this.customGroundY(this.playerPos.x, this.playerPos.z)
      : targetGroundY(this.playerPos, this.isSitting, state);
    this.playerPos.y += (groundY - this.playerPos.y) * Math.min(1, dt * 18);

    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.charFacingYaw;
    this.playerRoot.visible = true;


    const nowInLaundry = this.isInsideLaundry(state);

    const steady = this.steadyCamera();
    if (steady && this.cinematic.isActive()) this.cinematic.stop();
    const sprintFovBoost = !steady && !nowInLaundry && this.isSprinting ? 3.5 : 0;
    const targetFov = (this.cameraMode === 'isometric' ? 35 : 58) + sprintFovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    if (this.cinematic.update(dt, this.camera, this.smoothCamPos, this.smoothLookTarget)) return;

    const leaving = this.laundryOrbit.active && !nowInLaundry;
    const { pos, look } = this.computeDesiredCamera(state, dt);
    const blend = this.laundryOrbit.active || leaving ? 1 - Math.exp(-8 * dt) : 0;
    this.smoothCamPos.lerp(pos, blend || Math.min(1, dt * 8));
    this.smoothLookTarget.lerp(look, blend || Math.min(1, dt * 10));
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);
  }

}
