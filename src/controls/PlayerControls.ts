import * as THREE from 'three';
import { AABB } from '../world/KosWorld';
import { GameState } from '../types';
import { clampWalkArea } from '../world/walkArea';

export type CameraMode = 'isometric' | 'third_person';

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
  public laundryCamView: 'counter' | 'machines' | 'free' = 'counter';
  private autoYawTarget: number | null = null;
  private autoPitchTarget: number | null = null;

  private playerRoot: THREE.Group;
  private onWalkState: (walking: boolean) => void;
  private keys = new Set<string>();
  private domElement: HTMLElement;

  public charFacingYaw = Math.PI;
  private smoothCamPos = new THREE.Vector3(7.5, 9.5, 12.2);
  private smoothLookTarget = new THREE.Vector3(0, 1.0, 2.0);
  private walkTarget: THREE.Vector3 | null = null;

  // Touch joystick & look state (iOS / Android)
  private joyX = 0;
  private joyY = 0;
  private joyTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private isTouchDevice = false;

  public isSitting = false;
  public isSprinting = false;
  public sprintLocked = false;
  public canSprint = true;
  private wasInsideLaundry = false;
  private savedOutdoorYaw = Math.atan2(7.2, 9.4);
  private savedOutdoorPitch = 0.66;
  private departureWaypoints: { x: number; z: number }[] = [];
  private onDepartureDone: (() => void) | null = null;
  private lastTrafficWarnTime = -10;
  private readonly playerRadius = 0.3;
  private readonly moveSpeed = 4.6;
  private readonly isoBaseDist = 14.5;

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
    this.bindDesktopEvents();
    this.bindTouchEvents();
    this.syncCameraImmediate();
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

  /** Apakah lahan Blok B sudah dibeli; disinkronkan dari `update(state)` tiap frame. */
  private hasBlockB = false;

  public setWalkTarget(x: number, z: number) {
    this.standUpForward();
    const target = clampWalkArea(x, z, this.hasBlockB);
    this.walkTarget = new THREE.Vector3(target.x, 0, target.z);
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

  public startDepartureWalk(onDone: () => void) {
    this.standUpForward();
    this.walkTarget = null;
    this.enabled = false;
    this.departureWaypoints = [];
    if (this.playerPos.y > 1.8) {
      this.departureWaypoints.push({ x: -6.85, z: -1.6 });
      this.departureWaypoints.push({ x: -6.85, z: 1.8 });
    }
    this.departureWaypoints.push({ x: 0, z: 3.8 });
    this.departureWaypoints.push({ x: 0, z: 7.2 });
    this.departureWaypoints.push({ x: 4.5, z: 7.2 });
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

  /** Satu-satunya jalan mengubah status gerak dari luar kelas; kunci tertahan dibuang saat dimatikan. */
  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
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
    this.isoZoom = Math.max(0.38, this.isoZoom - 0.16);
  }

  public zoomOut() {
    this.isoZoom = Math.min(1.85, this.isoZoom + 0.16);
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'isometric' ? 'third_person' : 'isometric';
    this.applyFovForMode();
    this.syncCameraImmediate();
    return this.cameraMode;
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

  private bindDesktopEvents() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.keys.clear();
    });

    // Mouse wheel zoom in BOTH isometric and third_person modes
    this.domElement.style.touchAction = 'none';
    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.isoZoom = Math.max(0.38, Math.min(1.85, this.isoZoom + e.deltaY * 0.0009));
      },
      { passive: false }
    );

    // Prevent context menu on right-click drag
    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    // Drag (left or right mouse button) to orbit/tilt camera in BOTH isometric and third_person modes!
    let dragging = false;
    let dragDist = 0;
    let lastX = 0;
    let lastY = 0;
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 0 || e.button === 2) {
        dragging = true;
        dragDist = 0;
        this.wasDragging = false;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);
      if (dragDist > 6) {
        this.wasDragging = true;
      }
      if (this.cameraMode === 'isometric') {
        if (dragDist > 4) {
          this.autoYawTarget = null;
          this.autoPitchTarget = null;
          this.isoYaw -= dx * 0.0065;
          this.isoPitch = Math.max(0.36, Math.min(1.12, this.isoPitch + dy * 0.0045));
        }
      } else {
        this.autoYawTarget = null;
        this.autoPitchTarget = null;
        this.yaw -= dx * 0.0045;
        this.pitch = Math.max(-0.75, Math.min(0.3, this.pitch - dy * 0.0045));
      }
    });
    window.addEventListener('mouseup', () => {
      dragging = false;
      if (this.wasDragging) {
        // Reset flag right after click event finishes propagating
        setTimeout(() => {
          this.wasDragging = false;
        }, 40);
      }
    });
  }

  private bindTouchEvents() {
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');
    const lookZone = document.getElementById('touch-look-zone');

    // Dynamic floating joystick: touch & drag anywhere on the left half of the screen!
    // Quick taps (< 7px) still pass through cleanly to 3D object interaction.
    const maxR = 42;
    let joyOriginX = 0;
    let joyOriginY = 0;
    let joyActivated = false;

    const showFloatingJoy = (ox: number, oy: number) => {
      if (!joyBase) return;
      joyBase.style.left = `${ox}px`;
      joyBase.style.top = `${oy}px`;
      joyBase.classList.add('active');
    };

    const hideFloatingJoy = () => {
      if (joyBase) joyBase.classList.remove('active');
      if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
    };

    const mapTouch = (t: Touch) =>
      document.body.classList.contains('auto-landscape-rotated')
        ? { x: t.clientY, y: window.innerWidth - t.clientX, w: window.innerHeight }
        : { x: t.clientX, y: t.clientY, w: window.innerWidth };

    const updateFloatingJoy = (touch: Touch) => {
      const pt = mapTouch(touch);
      let dx = pt.x - joyOriginX;
      let dy = pt.y - joyOriginY;
      const dist = Math.hypot(dx, dy);
      if (!joyActivated) {
        if (dist < 7) return;
        joyActivated = true;
        this.wasDragging = true;
        showFloatingJoy(joyOriginX, joyOriginY);
      }
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joyX = dx / maxR;
      this.joyY = dy / maxR;
      this.walkTarget = null;
      if (joyKnob) {
        joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }
    };

    // Bind floating joystick (left half) + 1-finger 360° orbit (right half) + 2-finger pinch zoom directly on canvas!
    const bindOrbitSurface = (surface: HTMLElement) => {
      surface.style.touchAction = 'none';
      let pinchDist = 0;
      let touchDragDist = 0;

      surface.addEventListener('touchstart', (e) => {
        if (!this.enabled) return;
        if (e.touches.length === 2 && this.joyTouchId === null) {
          e.preventDefault();
          this.lookTouchId = null;
          this.wasDragging = true;
          pinchDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          return;
        }
        for (const t of Array.from(e.changedTouches)) {
          const pt = mapTouch(t);
          const isLeftHalf = pt.x < pt.w * 0.48;
          if (isLeftHalf && this.joyTouchId === null) {
            this.joyTouchId = t.identifier;
            joyOriginX = pt.x;
            joyOriginY = pt.y;
            joyActivated = false;
            this.wasDragging = false;
          } else if (this.lookTouchId === null && t.identifier !== this.joyTouchId) {
            this.lookTouchId = t.identifier;
            this.lastLookX = pt.x;
            this.lastLookY = pt.y;
            touchDragDist = 0;
            this.wasDragging = false;
          }
        }
      }, { passive: false });

      surface.addEventListener('touchmove', (e) => {
        if (!this.enabled) return;
        if (e.touches.length === 2 && this.joyTouchId === null) {
          e.preventDefault();
          const curDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (pinchDist > 0) {
            this.isoZoom = Math.max(0.38, Math.min(1.85, this.isoZoom - (curDist - pinchDist) * 0.004));
          }
          pinchDist = curDist;
          this.wasDragging = true;
          return;
        }
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === this.joyTouchId) {
            updateFloatingJoy(t);
            if (joyActivated) e.preventDefault();
          } else if (t.identifier === this.lookTouchId) {
            const pt = mapTouch(t);
            const dx = pt.x - this.lastLookX;
            const dy = pt.y - this.lastLookY;
            this.lastLookX = pt.x;
            this.lastLookY = pt.y;
            touchDragDist += Math.hypot(dx, dy);
            if (touchDragDist > 5) {
              e.preventDefault();
              this.wasDragging = true;
              this.autoYawTarget = null;
              this.autoPitchTarget = null;
              if (this.cameraMode === 'isometric') {
                this.isoYaw -= dx * 0.008;
                this.isoPitch = Math.max(0.28, Math.min(1.18, this.isoPitch + dy * 0.0055));
              } else {
                this.yaw -= dx * 0.0065;
                this.pitch = Math.max(-0.75, Math.min(0.35, this.pitch - dy * 0.006));
              }
            }
          }
        }
      }, { passive: false });

      const endTouch = (e: TouchEvent) => {
        if (e.touches.length < 2) pinchDist = 0;
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === this.joyTouchId) {
            this.joyTouchId = null;
            this.joyX = 0;
            this.joyY = 0;
            const wasActive = joyActivated;
            joyActivated = false;
            hideFloatingJoy();
            if (wasActive) {
              setTimeout(() => {
                this.wasDragging = false;
              }, 80);
            }
          }
          if (t.identifier === this.lookTouchId) {
            this.lookTouchId = null;
            if (this.wasDragging) {
              setTimeout(() => {
                this.wasDragging = false;
              }, 80);
            }
          }
        }
      };
      surface.addEventListener('touchend', endTouch);
      surface.addEventListener('touchcancel', endTouch);
    };

    bindOrbitSurface(this.domElement);
    if (lookZone) {
      // Let touches pass through directly to canvas so tap-to-walk & 360° orbit never conflict!
      lookZone.style.pointerEvents = 'none';
    }
  }

  public isInsideLaundry(state?: GameState): boolean {
    if (!state || !state.upgrades.lahan_baru || state.sideBusiness !== 'laundry') return false;
    return (
      this.playerPos.x >= 18.08 &&
      this.playerPos.x <= 20.95 &&
      this.playerPos.z >= 0.08 &&
      this.playerPos.z <= 4.98
    );
  }

  private readonly _desiredCam = {
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };

  private computeDesiredCamera(state?: GameState): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const { pos, look } = this._desiredCam;
    if (this.isInsideLaundry(state)) {
      if (this.laundryCamView === 'counter') {
        // Fixed Warteg-style serving camera in front of the machines (unobstructed view of counter & 3 customers!)
        pos.set(19.75, 1.72, 2.55);
        look.set(16.65, 1.22, 2.55);
        return this._desiredCam;
      }
      if (this.laundryCamView === 'machines') {
        // Positioned at the inner edge of the counter (clear of outside customers/umbrellas) with 58° interior FOV so all 3 Washer-Dryer towers fit cleanly!
        pos.set(17.95, 1.56, 2.55);
        look.set(20.42, 1.12, 2.55);
        return this._desiredCam;
      }
      // Free 360° orbit POV inside Laundry when player chooses 'Kamera Bebas'
      const dist = 3.1 * Math.max(0.45, Math.min(2.2, this.isoZoom));
      const pitch = Math.max(0.18, Math.min(1.15, this.isoPitch));
      const horiz = Math.cos(pitch) * dist;
      const height = Math.sin(pitch) * dist;
      const yawAngle = this.cameraMode === 'isometric' ? this.isoYaw : this.yaw;
      pos.set(
        this.playerPos.x + Math.sin(yawAngle) * horiz,
        Math.max(1.15, this.playerPos.y + 1.15 + height * 0.72),
        this.playerPos.z + Math.cos(yawAngle) * horiz
      );
      look.set(
        this.playerPos.x - Math.sin(yawAngle) * 1.45,
        this.playerPos.y + 1.25,
        this.playerPos.z - Math.cos(yawAngle) * 1.45
      );
      return this._desiredCam;
    }
    if (this.cameraMode === 'isometric') {
      const inRoom = this.playerPos.z < -3.35;
      // Cozy close-up dollhouse framing when inside a room (like Warung Life / Indonesian life-sim!)
      const dist = this.isoBaseDist * this.isoZoom * (inRoom ? 0.56 : 1.0);
      const pitch = inRoom ? Math.max(0.58, Math.min(0.88, this.isoPitch)) : this.isoPitch;
      const horiz = Math.cos(pitch) * dist;
      const height = Math.sin(pitch) * dist;
      pos.set(
        this.playerPos.x + Math.sin(this.isoYaw) * horiz,
        this.playerPos.y + height,
        this.playerPos.z + Math.cos(this.isoYaw) * horiz
      );
      look.set(
        this.playerPos.x,
        this.playerPos.y + (inRoom ? 0.85 : 1.0),
        this.playerPos.z + (inRoom ? -0.15 : 0)
      );
      return this._desiredCam;
    }

    // Third-person over-the-shoulder fallback (also supports zoom!)
    const inRoom = this.playerPos.z < -3.4;
    const dist = (inRoom ? 1.9 : 3.3) * Math.max(0.65, Math.min(1.6, this.isoZoom));
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    pos.set(
      Math.max(-11.5, Math.min(25.0, this.playerPos.x + sinY * cosP * dist + cosY * 0.25)),
      Math.max(0.9, Math.min(inRoom ? 2.85 : 6.2, this.playerPos.y + 1.55 - sinP * dist)),
      Math.max(-14.0, Math.min(25.5, this.playerPos.z + cosY * cosP * dist - sinY * 0.25))
    );
    look.set(
      this.playerPos.x - sinY * 3.0,
      this.playerPos.y + 1.38 + Math.sin(this.pitch) * 2.0,
      this.playerPos.z - cosY * 3.0
    );
    return this._desiredCam;
  }

  private syncCameraImmediate() {
    const { pos, look } = this.computeDesiredCamera();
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
    } else if (this.enabled) {
      let forward = 0;
      let strafe = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
      if (this.keys.has('KeyD') || (this.cameraMode === 'isometric' && this.keys.has('ArrowRight'))) strafe += 1;
      if (this.keys.has('KeyA') || (this.cameraMode === 'isometric' && this.keys.has('ArrowLeft'))) strafe -= 1;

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

      const joyFullPush = Math.hypot(this.joyX, this.joyY) > 0.85;
      const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const wantsSprint = this.canSprint && !this.isSitting && (shiftHeld || this.sprintLocked || joyFullPush);

      const inputLen = Math.hypot(forward, strafe);
      if (inputLen > 0.05) {
        this.standUpForward();
        this.walkTarget = null;
        if (inputLen > 1) {
          forward /= inputLen;
          strafe /= inputLen;
        }
        const activeSpeed = wantsSprint ? this.moveSpeed * 1.62 : this.moveSpeed;
        this.isSprinting = wantsSprint;
        if (this.isInsideLaundry(state) && this.laundryCamView !== 'free') {
          // Align WASD / joystick directly to the fixed Laundry camera view!
          // 'counter' looks toward -X (right = -Z); 'machines' looks toward +X (right = +Z).
          const sign = this.laundryCamView === 'machines' ? 1 : -1;
          vx = sign * forward * activeSpeed * dt;
          vz = sign * strafe * activeSpeed * dt;
        } else if (this.cameraMode === 'isometric') {
          // Move aligned to current rotated isometric camera yaw (works inside Laundry 360° POV too!)
          const camForward = new THREE.Vector3(
            -Math.sin(this.isoYaw),
            0,
            -Math.cos(this.isoYaw)
          ).normalize();
          const camRight = new THREE.Vector3(-camForward.z, 0, camForward.x);
          vx = (camForward.x * forward + camRight.x * strafe) * activeSpeed * dt;
          vz = (camForward.z * forward + camRight.z * strafe) * activeSpeed * dt;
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
          const activeSpeed = wantsSprint ? this.moveSpeed * 1.62 : this.moveSpeed;
          this.isSprinting = wantsSprint;
          const step = Math.min(dist, activeSpeed * dt);
          vx = (dx / dist) * step;
          vz = (dz / dist) * step;
          movingSpeed = 1;
        }
      } else {
        this.isSprinting = false;
      }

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
        this.resolveCollisions(colliders, state);

        const walk = clampWalkArea(this.playerPos.x, this.playerPos.z, this.hasBlockB);
        this.playerPos.x = walk.x;
        this.playerPos.z = walk.z;

        // Strict Lantai 2 floor-footprint guard so player can NEVER walk onto thin air / float!
        if (this.playerPos.y > 1.8) {
          const maxFloor2X = state.upgrades.blok_b_lantai_2 ? 20.32 : 5.82;
          if (this.playerPos.x > maxFloor2X) this.playerPos.x = maxFloor2X;
          // Skybridge corridor between Blok A (x=5.82) & Blok B (x=8.55) stays on balcony strip
          if (state.upgrades.blok_b_lantai_2 && this.playerPos.x > 5.85 && this.playerPos.x < 8.55) {
            this.playerPos.z = Math.max(-2.75, Math.min(-1.42, this.playerPos.z));
          }
          // Left edge of stair landing
          if (this.playerPos.x < -7.4) this.playerPos.x = -7.4;
          // Front railing of 2nd floor balcony (except staircase entrance at x <= -6.02)
          if (this.playerPos.x > -6.02 && this.playerPos.z > -1.42) {
            this.playerPos.z = -1.42;
          }
          // Back edge of stair landing (no floor behind z = -2.42 when x < -5.85)
          if (this.playerPos.x < -5.85 && this.playerPos.z < -2.42) {
            this.playerPos.z = -2.42;
          }
        }

        // Cancel tap-to-walk if collision or world/balcony boundary stopped forward progress (prevents walking in place)
        if (this.walkTarget) {
          const movedDist = Math.hypot(this.playerPos.x - curX, this.playerPos.z - curZ);
          const intendedDist = Math.hypot(vx, vz);
          if (intendedDist > 0.001 && movedDist < intendedDist * 0.15) {
            this.walkTarget = null;
          }
        }

        // Strict staircase side & under-stair corner anti-penetration!
        // On Floor 1, player can ONLY enter the stairs from the front bottom step (z > 1.35) and NEVER clip through the side or under-stair corner!
        if (state.upgrades.lantai_2) {
          const prevOnStairBand = curX <= -6.05 && curX >= -7.58 && curZ <= 1.65 && curZ >= -1.55;
          if (prevOnStairBand && this.playerPos.y > 0.22) {
            this.playerPos.x = Math.max(-7.38, Math.min(-6.32, this.playerPos.x));
          } else if (this.playerPos.y <= 0.35) {
            // Block entering the side or underneath the staircase footprint (x < -5.82, z between -2.55 and 1.32)
            const insideUnderStair =
              this.playerPos.x < -5.82 &&
              this.playerPos.z < 1.32 &&
              this.playerPos.z > -2.55;
            if (insideUnderStair) {
              const wasOutsideX = curX >= -5.82;
              const wasOutsideZ = curZ <= -2.55 || curZ >= 1.32;
              if (wasOutsideX) this.playerPos.x = curX;
              if (wasOutsideZ && !wasOutsideX) this.playerPos.z = curZ;
              if (!wasOutsideX && !wasOutsideZ) {
                this.playerPos.x = -5.82;
              }
            }
          }
        }

        const targetFacing = Math.atan2(vx, vz);
        let diff = targetFacing - this.charFacingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.charFacingYaw += diff * Math.min(1, dt * 13);
      }
    }

    // Smooth elevation for Lantai 2 staircase + 2nd floor balcony + veranda step + BOTH raised sidewalks!
    const onSidewalk =
      (this.playerPos.z >= 6.02 && this.playerPos.z <= 7.82) ||
      (this.playerPos.z >= 14.68 && this.playerPos.z <= 18.25);
    let targetGroundY = this.playerPos.z < -1.1 ? 0.14 : onSidewalk ? 0.13 : 0.0;
    if (this.isSitting) {
      targetGroundY = this.playerPos.y;
    } else if (state.upgrades.lantai_2) {
      const onStairs =
        this.playerPos.x <= -6.0 &&
        this.playerPos.x >= -7.65 &&
        this.playerPos.z <= 1.75 &&
        this.playerPos.z >= -1.65;
      if (onStairs) {
        const t = Math.max(0, Math.min(1, (1.65 - this.playerPos.z) / 3.0));
        targetGroundY = t * 3.32;
      } else if (
        this.playerPos.y > 1.8 &&
        this.playerPos.x <= (state.upgrades.blok_b_lantai_2 ? 20.6 : 6.2) &&
        this.playerPos.x >= -7.65 &&
        this.playerPos.z <= -1.05
      ) {
        targetGroundY = 3.32;
      }
    }
    this.playerPos.y += (targetGroundY - this.playerPos.y) * Math.min(1, dt * 15);

    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.charFacingYaw;
    this.playerRoot.visible = true;

    this.onWalkState(movingSpeed > 0.05);

    // Auto-orient camera behind Juragan facing customers upon entering Laundry, while keeping full 360° orbit & zoom!
    const nowInLaundry = this.isInsideLaundry(state);
    if (nowInLaundry && !this.wasInsideLaundry) {
      this.savedOutdoorYaw = this.isoYaw;
      this.savedOutdoorPitch = this.isoPitch;
      this.isoYaw = Math.PI / 2; // behind Juragan (+X) looking across counter (-X) at queuing customers!
      this.isoPitch = 0.34;
      this.yaw = Math.PI / 2;
    } else if (!nowInLaundry && this.wasInsideLaundry) {
      this.isoYaw = this.savedOutdoorYaw;
      this.isoPitch = this.savedOutdoorPitch;
    }
    this.wasInsideLaundry = nowInLaundry;

    const sprintFovBoost = !nowInLaundry && this.isSprinting ? 3.5 : 0;
    const targetFov = (nowInLaundry ? 58 : this.cameraMode === 'isometric' ? 35 : 58) + sprintFovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }

    const { pos, look } = this.computeDesiredCamera(state);
    this.smoothCamPos.lerp(pos, Math.min(1, dt * 8));
    this.smoothLookTarget.lerp(look, Math.min(1, dt * 10));
    this.camera.position.copy(this.smoothCamPos);
    this.camera.lookAt(this.smoothLookTarget);
  }

  private resolveCollisions(colliders: AABB[], state: GameState): boolean {
    // Sleek circle-vs-AABB depenetration (2 passes) so Juragan glides smoothly around furniture & corners and NEVER gets stuck!
    const r = Math.min(this.playerRadius, 0.25);
    const playerFloor: 1 | 2 = this.playerPos.y > 1.8 ? 2 : 1;
    let hadCollision = false;

    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) {
        if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
        if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
        if (c.requireTaman && (!state.upgrades.taman_mewah || state.upgrades.kolam_mewah)) continue;
        if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
        if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
        if (c.requireKolamMewah && !state.upgrades.kolam_mewah) continue;
        if (c.requireNoKolamMewah && state.upgrades.kolam_mewah && state.upgrades.lahan_baru) continue;
        if (c.requireLaundry && (!state.upgrades.lahan_baru || state.sideBusiness !== 'laundry')) continue;
        if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
        if (c.floor && c.floor !== playerFloor) continue;
        if (c.doorRoomIndex !== undefined && state.rooms[c.doorRoomIndex]?.doorOpen) continue;
        if (c.bathDoorRoomIndex !== undefined && state.rooms[c.bathDoorRoomIndex]?.bathDoorOpen) continue;
        if (c.furnitureRoomIndex !== undefined && c.furnitureTypes) {
          const room = state.rooms[c.furnitureRoomIndex];
          if (!room || !c.furnitureTypes.some((ft) => room.furniture[ft])) continue;
        }

        const px = this.playerPos.x;
        const pz = this.playerPos.z;
        const closestX = Math.max(c.minX, Math.min(px, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pz, c.maxZ));
        const dx = px - closestX;
        const dz = pz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < r * r) {
          hadCollision = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = r - dist;
            this.playerPos.x += (dx / dist) * overlap;
            this.playerPos.z += (dz / dist) * overlap;
          } else {
            // Player center is inside the AABB — push out along the shortest axis so they can NEVER be trapped!
            const toLeft = Math.abs(px - c.minX);
            const toRight = Math.abs(c.maxX - px);
            const toTop = Math.abs(pz - c.minZ);
            const toBottom = Math.abs(c.maxZ - pz);
            const minPen = Math.min(toLeft, toRight, toTop, toBottom);
            if (minPen === toLeft) this.playerPos.x = c.minX - r;
            else if (minPen === toRight) this.playerPos.x = c.maxX + r;
            else if (minPen === toTop) this.playerPos.z = c.minZ - r;
            else this.playerPos.z = c.maxZ + r;
          }
        }
      }
      // Hard circular push-out for Central Luxury Koi Pond (cx=7.45, cz=1.65, radius=2.55) so player can never clip inside
      if (playerFloor === 1 && state.upgrades.kolam_mewah && state.upgrades.lahan_baru) {
        const dxK = this.playerPos.x - 7.45;
        const dzK = this.playerPos.z - 1.65;
        const distK = Math.hypot(dxK, dzK);
        const minDistK = 2.55 + r;
        if (distK < minDistK) {
          const nxK = distK > 0.001 ? dxK / distK : 0;
          const nzK = distK > 0.001 ? dzK / distK : 1;
          this.playerPos.x = 7.45 + nxK * minDistK;
          this.playerPos.z = 1.65 + nzK * minDistK;
          hadCollision = true;
        }
      }
    }
    return hadCollision;
  }
}
