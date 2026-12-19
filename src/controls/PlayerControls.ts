import * as THREE from 'three';
import { AABB } from '../world/KosWorld';
import { GameState, type CameraDistancePreset } from '../types';
import { buildDepartureWaypoints, clampPlayerPosition, clampWalkArea } from '../world/walkArea';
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
import { resolvePlayerCollisions } from './collision';
import { blockStairClipping, clampToUpperFloor, targetGroundY } from './floorGuards';
import { bindDesktopInput } from './desktopInput';
import { bindTouchInput } from './touchInput';

export type { CameraMode } from './camera';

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
  public laundryCamView: LaundryCamView = 'free';
  private autoYawTarget: number | null = null;
  private autoPitchTarget: number | null = null;
  /** Preset jarak kamera aktif (dekat/sedang/lebar); jaraknya meluncur halus ke target. */
  public cameraPreset: CameraDistancePreset = 'sedang';
  private zoomTarget: number | null = null;
  /** State kamera bebas Mode Foto (orbit/zoom/geser). */
  public readonly photo: PhotoCameraState = createPhotoCameraState();

  private playerRoot: THREE.Group;
  private onWalkState: (walking: boolean) => void;
  private keys = new Set<string>();
  private domElement: HTMLElement;

  public charFacingYaw = Math.PI;
  private smoothCamPos = new THREE.Vector3(7.5, 9.5, 12.2);
  private smoothLookTarget = new THREE.Vector3(0, 1.0, 2.0);
  private cinematicPos = new THREE.Vector3();
  private cinematicLook = new THREE.Vector3();
  private cinematicOrbit: {
    targetX: number;
    targetY: number;
    targetZ: number;
    radius: number;
    height: number;
    elapsed: number;
    duration: number;
  } | null = null;
  private walkTarget: THREE.Vector3 | null = null;

  // Touch joystick & look state (iOS / Android)
  private joyX = 0;
  private joyY = 0;
  private isTouchDevice = false;

  public isSitting = false;
  public isSprinting = false;
  public sprintLocked = false;
  public canSprint = true;
  /** Kunci gerak sementara (misal selama animasi menyapu sampah). */
  public movementLocked = false;
  private departureWaypoints: { x: number; z: number }[] = [];
  private onDepartureDone: (() => void) | null = null;
  private lastTrafficWarnTime = -10;
  private readonly playerRadius = 0.3;
  private readonly moveSpeed = 4.6;
  private inputAbort = new AbortController();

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
    bindTouchInput(this, this.domElement, this.inputAbort.signal);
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
  private hasBlockB = false;
  private hasLaundryLot = false;

  public setWalkTarget(x: number, z: number) {
    this.standUpForward();
    const target = clampWalkArea(x, z, this.hasBlockB, this.hasLaundryLot);
    if (this.walkTarget) this.walkTarget.set(target.x, 0, target.z);
    else this.walkTarget = new THREE.Vector3(target.x, 0, target.z);
  }

  public sitAt(x: number, y: number, z: number, facingYaw: number) {
    this.walkTarget = null;
    this.isSitting = true;
    this.playerPos.set(x, y, z);
    this.charFacingYaw = facingYaw;
  }

  public teleportTo(x: number, y: number, z: number, facingYaw?: number) {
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
    this.cinematicOrbit = {
      targetX,
      targetY,
      targetZ,
      radius,
      height,
      elapsed: 0,
      duration: Math.max(0.5, duration),
    };
  }

  /** Hentikan sorotan kamera sinematik dan kembalikan kamera secara halus ke pemain. */
  public stopCinematicOrbit(): void {
    this.cinematicOrbit = null;
  }

  public isCinematicActive(): boolean {
    return this.cinematicOrbit !== null;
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
      this.standUpForward();
      this.walkTarget = null;
    } else {
      this.isSprinting = false;
    }
    return this.sprintLocked;
  }

  public resetToYard() {
    this.isSitting = false;
    this.isSprinting = false;
    this.sprintLocked = false;
    this.walkTarget = null;
    this.departureWaypoints = [];
    this.onDepartureDone = null;
    this.keys.clear();
    this.enabled = true;
    this.playerPos.set(0, 0, 2.8);
    this.charFacingYaw = Math.PI;
    this.syncCameraImmediate();
  }

  /** Satu-satunya jalan mengubah status gerak dari luar kelas; kunci & joystick tertahan dibuang saat dimatikan. */
  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.isSprinting = false;
    }
  }

  public isInputActive(): boolean {
    return (
      this.keys.size > 0 ||
      Math.abs(this.joyX) > 0.05 ||
      Math.abs(this.joyY) > 0.05 ||
      this.walkTarget !== null ||
      this.sprintLocked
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
    return isInsideLaundryArea(this.playerPos, state);
  }

  private readonly _desiredCam: CameraPose = {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };

  private computeDesiredCamera(state?: GameState): CameraPose {
    return computeDesiredCamera(this, this.isInsideLaundry(state), this._desiredCam);
  }

  public syncCameraImmediate(state?: GameState) {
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
    let vx = 0;
    let vz = 0;
    let movingSpeed = 0;
    // Sinkronkan tiap frame (bukan hanya saat bergerak!) supaya tap-to-walk pertama setelah
    // memuat save atau membeli Lahan Blok B sudah memakai batas area yang benar.
    this.hasBlockB = Boolean(state.upgrades.lahan_baru);
    this.hasLaundryLot = Boolean(state.upgrades.lahan_baru && state.sideBusiness === 'laundry' && state.upgrades.laundry_mewah);

    if (this.photo.active) {
      this.updatePhotoCamera(dt);
      return;
    }

    if (this.departureWaypoints.length > 0) {
      const wp = this.departureWaypoints[0];
      const dx = wp.x - this.playerPos.x;
      const dz = wp.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        this.departureWaypoints.shift();
        if (this.departureWaypoints.length === 0 && this.onDepartureDone) {
          const cb = this.onDepartureDone;
          this.onDepartureDone = null;
          this.onWalkState(false);
          cb();
          return;
        }
      } else {
        const step = Math.min(dist, this.moveSpeed * 1.15 * dt);
        vx = (dx / dist) * step;
        vz = (dz / dist) * step;
        this.playerPos.x += vx;
        this.playerPos.z += vz;
        movingSpeed = 1;
        const targetFacing = Math.atan2(vx, vz);
        let diff = targetFacing - this.charFacingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.charFacingYaw += diff * Math.min(1, dt * 13);
      }
    } else if (this.movementLocked) {
      this.walkTarget = null;
      this.isSprinting = false;
      this.onWalkState(false);
    } else if (this.enabled) {
      const move = this.computeManualMoveVelocity(dt, state);
      vx = move.vx;
      vz = move.vz;
      movingSpeed = move.movingSpeed;
      this.applyPlayerMovement(dt, elapsed, colliders, state, vx, vz, movingSpeed, isTrafficBlocking, onTrafficWarning);
    }
    this.syncPlayerGroundAndCamera(dt, state, movingSpeed);
  }

  private computeManualMoveVelocity(dt: number, state: GameState): { vx: number; vz: number; movingSpeed: number } {
    let vx = 0;
    let vz = 0;
    let movingSpeed = 0;
      let forward = 0;
      let strafe = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
      if (this.keys.has('KeyD') || (this.cameraMode === 'isometric' && this.keys.has('ArrowRight'))) strafe += 1;
      if (this.keys.has('KeyA') || (this.cameraMode === 'isometric' && this.keys.has('ArrowLeft'))) strafe -= 1;

      this.updateCameraAutoAlign(dt);
      forward -= this.joyY;
      strafe += this.joyX;

      // PUBG-style Auto-Sprint lock: hands-free forward run when idle, or sprint in any 360° direction you steer!
      if (this.sprintLocked) {
        const pullBackIn3p =
          this.cameraMode !== 'isometric' &&
          (forward < -0.25 || this.keys.has('KeyS') || this.keys.has('ArrowDown'));
        if (!this.canSprint || pullBackIn3p) {
          this.sprintLocked = false;
        } else if (Math.hypot(forward, strafe) < 0.08) {
          forward = 1;
        }
      }

      const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const wantsSprint = this.canSprint && !this.isSitting && (shiftHeld || this.sprintLocked);

      const inputLen = Math.hypot(forward, strafe);
      if (inputLen > 0.05) {
        this.standUpForward();
        this.walkTarget = null;
        if (inputLen > 1) {
          forward /= inputLen;
          strafe /= inputLen;
        }
        const activeSpeed = wantsSprint ? this.moveSpeed * 1.38 : this.moveSpeed;
        this.isSprinting = wantsSprint;
        if (this.isInsideLaundry(state) && this.laundryCamView !== 'free') {
          // Align WASD / joystick directly to the active Laundry camera angle
          let fwdX = 0;
          let fwdZ = -1;
          if (this.laundryCamView === 'overview') {
            fwdX = 0.54;
            fwdZ = -0.84;
          } else if (this.laundryCamView === 'counter') {
            fwdX = 0;
            fwdZ = 1;
          } else if (this.laundryCamView === 'machines') {
            fwdX = 0;
            fwdZ = -1;
          } else if (this.laundryCamView === 'ironing') {
            fwdX = 1;
            fwdZ = 0;
          }
          const rightX = -fwdZ;
          const rightZ = fwdX;
          vx = (fwdX * forward + rightX * strafe) * activeSpeed * dt;
          vz = (fwdZ * forward + rightZ * strafe) * activeSpeed * dt;
        } else if (this.cameraMode === 'isometric') {
          // Move aligned to current rotated isometric camera yaw (works inside Laundry 360° POV too!)
          const fwdX = -Math.sin(this.isoYaw);
          const fwdZ = -Math.cos(this.isoYaw);
          const rightX = -fwdZ;
          const rightZ = fwdX;
          vx = (fwdX * forward + rightX * strafe) * activeSpeed * dt;
          vz = (fwdZ * forward + rightZ * strafe) * activeSpeed * dt;
        } else {
          const sin = Math.sin(this.yaw);
          const cos = Math.cos(this.yaw);
          vx = (-sin * forward + cos * strafe) * activeSpeed * dt;
          vz = (-cos * forward - sin * strafe) * activeSpeed * dt;
        }
        movingSpeed = Math.min(1, inputLen);
      } else if (this.walkTarget) {
        // Click/Tap-to-walk smoothly!
        const dx = this.walkTarget.x - this.playerPos.x;
        const dz = this.walkTarget.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          this.walkTarget = null;
          this.isSprinting = false;
        } else {
          const activeSpeed = wantsSprint ? this.moveSpeed * 1.38 : this.moveSpeed;
          this.isSprinting = wantsSprint;
          const step = Math.min(dist, activeSpeed * dt);
          vx = (dx / dist) * step;
          vz = (dz / dist) * step;
          movingSpeed = 1;
        }
      } else {
        this.isSprinting = false;
      }
    return { vx, vz, movingSpeed };
  }

  private updateCameraAutoAlign(dt: number): void {
      if (this.autoYawTarget !== null) {
        const curYaw = this.cameraMode === 'isometric' ? this.isoYaw : this.yaw;
        let diff = this.autoYawTarget - curYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const step = diff * Math.min(1, dt * 6.5);
        if (this.cameraMode === 'isometric') this.isoYaw += step;
        else this.yaw += step;
        if (Math.abs(diff) < 0.02) {
          if (this.cameraMode === 'isometric') this.isoYaw = this.autoYawTarget;
          else this.yaw = this.autoYawTarget;
          this.autoYawTarget = null;
        }
      }
      if (this.autoPitchTarget !== null && this.cameraMode === 'isometric') {
        const pDiff = this.autoPitchTarget - this.isoPitch;
        this.isoPitch += pDiff * Math.min(1, dt * 6.5);
        if (Math.abs(pDiff) < 0.015) {
          this.isoPitch = this.autoPitchTarget;
          this.autoPitchTarget = null;
        }
      }

      if (this.cameraMode === 'isometric') {
        if (this.keys.has('KeyQ')) this.isoYaw -= 1.8 * dt;
        if (this.keys.has('KeyR')) this.isoYaw += 1.8 * dt;
      } else {
        if (this.keys.has('ArrowLeft')) this.yaw += 2.0 * dt;
        if (this.keys.has('ArrowRight')) this.yaw -= 2.0 * dt;
      }
  }

  private applyPlayerMovement(dt: number, elapsed: number, colliders: AABB[], state: GameState, vx: number, vz: number, movingSpeed: number, isTrafficBlocking?: (x: number, z: number) => boolean, onTrafficWarning?: () => void): void {
      if (movingSpeed > 0.02) {
        const curX = this.playerPos.x;
        const curZ = this.playerPos.z;
        const nextX = curX + vx;
        const nextZ = curZ + vz;
        // Let Juragan step onto the road so approaching vehicles brake & shout omelan, while solid vehicle AABBs block walking through any car/motorbike!
        if (
          isTrafficBlocking &&
          nextZ >= 7.7 &&
          nextZ <= 14.65 &&
          isTrafficBlocking(nextX, nextZ) &&
          elapsed - this.lastTrafficWarnTime > 2.6
        ) {
          this.lastTrafficWarnTime = elapsed;
          onTrafficWarning?.();
        }
        this.playerPos.x = nextX;
        this.playerPos.z = nextZ;
        resolvePlayerCollisions(this.playerPos, this.playerRadius, colliders, state);

        const walk = clampPlayerPosition(this.playerPos.x, this.playerPos.z, curZ, this.hasBlockB, this.hasLaundryLot);
        this.playerPos.x = walk.x;
        this.playerPos.z = walk.z;

        clampToUpperFloor(this.playerPos, state);

        // Cancel tap-to-walk if collision or world/balcony boundary stopped forward progress (prevents walking in place)
        if (this.walkTarget) {
          const movedDist = Math.hypot(this.playerPos.x - curX, this.playerPos.z - curZ);
          const intendedDist = Math.hypot(vx, vz);
          if (intendedDist > 0.001 && movedDist < intendedDist * 0.15) {
            this.walkTarget = null;
          }
        }

        blockStairClipping(this.playerPos, curX, curZ, state);

        const targetFacing = Math.atan2(vx, vz);
        let diff = targetFacing - this.charFacingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.charFacingYaw += diff * Math.min(1, dt * 13);
      }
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

  private syncPlayerGroundAndCamera(dt: number, state: GameState, movingSpeed: number): void {
    this.tweenZoom(dt);
    this.onWalkState(movingSpeed > 0.05);
    const groundY = targetGroundY(this.playerPos, this.isSitting, state);
    this.playerPos.y += (groundY - this.playerPos.y) * Math.min(1, dt * 15);

    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.charFacingYaw;
    this.playerRoot.visible = true;


    const nowInLaundry = this.isInsideLaundry(state);

    const sprintFovBoost = !nowInLaundry && this.isSprinting ? 3.5 : 0;
    const targetFov = (this.cameraMode === 'isometric' ? 35 : 58) + sprintFovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    if (this.cinematicOrbit) {
      const c = this.cinematicOrbit;
      c.elapsed += dt;
      const t = Math.min(1, c.elapsed / c.duration);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const angle = -0.42 + ease * 0.84;
      const zoomFactor = 1.08 - ease * 0.14;
      const r = c.radius * zoomFactor;
      this.cinematicPos.set(
        c.targetX + Math.sin(angle) * r,
        c.height + Math.sin(ease * Math.PI) * 0.9,
        c.targetZ + Math.cos(angle) * r,
      );
      this.cinematicLook.set(c.targetX, c.targetY, c.targetZ);
      this.smoothCamPos.lerp(this.cinematicPos, Math.min(1, dt * 4.2));
      this.smoothLookTarget.lerp(this.cinematicLook, Math.min(1, dt * 5.2));
      this.camera.position.copy(this.smoothCamPos);
      this.camera.lookAt(this.smoothLookTarget);
      if (t >= 1) this.cinematicOrbit = null;
      return;
    }

    const { pos, look } = this.computeDesiredCamera(state);
    this.smoothCamPos.lerp(pos, Math.min(1, dt * 8));
    this.smoothLookTarget.lerp(look, Math.min(1, dt * 10));
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);
  }

}
