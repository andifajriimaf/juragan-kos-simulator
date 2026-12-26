import type { InputHost } from './inputHost';
import {
  applyControlHandednessToBody,
  applyJoystickSizeToBody,
  getCameraInvertY,
  getCameraSensitivity,
  getControlHandedness,
  getJoystickMode,
  getJoystickSize,
  scaleCameraPitchDelta,
  scaleCameraYawDelta,
  type ControlHandedness,
} from '../ui/settings/touchControlsPref.ts';

export const JOYSTICK_LEFT_SPLIT_RATIO = 0.48;
export const JOYSTICK_EDGE_MARGIN = 68;
export const FIXED_JOYSTICK_MARGIN = 92;
const JOYSTICK_ACTIVATION_DISTANCE = 7;
const DRAG_CLICK_GUARD_MS = 80;

/** Titik tetap joystick mode "Tetap" di pojok bawah sesuai handedness (aman dari tepi layar). */
export function computeFixedJoystickOrigin(
  viewportW: number,
  viewportH: number,
  handedness: ControlHandedness = 'right',
  margin = FIXED_JOYSTICK_MARGIN
): { x: number; y: number } {
  const safeW = Math.max(0, viewportW);
  const safeH = Math.max(0, viewportH);
  const mx = Math.min(margin, safeW * 0.5);
  const my = Math.min(margin, safeH * 0.5);
  return {
    x: handedness === 'left' ? Math.max(mx, safeW - mx) : mx,
    y: Math.max(my, safeH - my),
  };
}

/** Return true when a touch X position falls in the joystick half for the chosen handedness. */
export function isJoystickZoneX(
  x: number,
  w: number,
  handedness: ControlHandedness = 'right'
): boolean {
  return handedness === 'left'
    ? x >= w * (1 - JOYSTICK_LEFT_SPLIT_RATIO)
    : x < w * JOYSTICK_LEFT_SPLIT_RATIO;
}

/** Clamp floating joystick origin so the 114–124px ring never clips past viewport edges. */
export function clampFloatingJoyOrigin(
  x: number,
  y: number,
  viewportW: number,
  viewportH: number,
  margin = JOYSTICK_EDGE_MARGIN
): { x: number; y: number } {
  const safeW = Math.max(0, viewportW);
  const safeH = Math.max(0, viewportH);
  const mx = Math.min(margin, safeW * 0.5);
  const my = Math.min(margin, safeH * 0.5);
  return {
    x: Math.max(mx, Math.min(safeW - mx, x)),
    y: Math.max(my, Math.min(safeH - my, y)),
  };
}

/**
 * Decide whether a 2-finger gesture should start pinch zoom.
 * In normal mode, 1 finger on left half + 1 on right half must allow simultaneous walk + orbit
 * regardless of which thumb touched down first.
 */
export function shouldStartPinchZoom(
  touches: readonly { x: number; w: number }[],
  joyTouchId: number | null,
  photoMode: boolean,
  joyActivated = false,
  handedness: ControlHandedness = 'right'
): boolean {
  if (touches.length !== 2) return false;
  if (photoMode) return true;
  const inJoy0 = isJoystickZoneX(touches[0].x, touches[0].w, handedness);
  const inJoy1 = isJoystickZoneX(touches[1].x, touches[1].w, handedness);
  // 1 jari di zona joystick + 1 jari di zona kamera -> jalan & putar kamera bersamaan.
  if (inJoy0 !== inJoy1) return false;
  // Joystick yang sudah diseret aktif tidak boleh dibajak jadi pinch meski jempol melewati garis tengah layar.
  if (joyTouchId !== null && joyActivated) return false;
  return true;
}

/** Handle untuk mematikan state sentuhan yang tertinggal (menu dibuka / app kembali aktif). */
export interface TouchInputHandle {
  reset(): void;
}

/** Floating joystick (left half), 1-finger orbit (right half) and 2-finger pinch zoom on the canvas. */
export function bindTouchInput(host: InputHost, dom: HTMLElement, signal?: AbortSignal): TouchInputHandle {
  applyControlHandednessToBody(getControlHandedness());
  applyJoystickSizeToBody(getJoystickSize());
  const binder = new TouchInputBinder(host, signal);
  binder.bind(dom);
  return { reset: () => binder.reset() };
}

class TouchInputBinder {
  private readonly host: InputHost;
  private readonly signal?: AbortSignal;
  private joyTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private joyStartX = 0;
  private joyStartY = 0;
  private joyActivated = false;
  private dragResetTimer: ReturnType<typeof setTimeout> | null = null;
  private pinchDist = 0;
  private touchDragDist = 0;
  // Mode Foto: seretan sisi kiri = geser fokus kamera bebas.
  private lastPanX = 0;
  private lastPanY = 0;
  private panDragDist = 0;
  private readonly joyBase = document.getElementById('joystick-base');
  private readonly joyKnob = document.getElementById('joystick-knob');
  private readonly lookZone = document.getElementById('touch-look-zone');

  constructor(host: InputHost, signal?: AbortSignal) {
    this.host = host;
    this.signal = signal;
    signal?.addEventListener('abort', () => this.reset(), { once: true });
  }

  bind(dom: HTMLElement): void {
    this.bindOrbitSurface(dom);
    if (this.lookZone) {
      // Let touches pass through directly to canvas so tap-to-walk & 360° orbit never conflict!
      this.lookZone.style.pointerEvents = 'none';
    }
  }



  // Dynamic floating joystick: touch & drag anywhere on the left half of the screen!
  // Quick taps (< 7px) still pass through cleanly to 3D object interaction.

  private showFloatingJoy(ox: number, oy: number): void {
    if (!this.joyBase) return;
    this.joyBase.style.left = `${ox}px`;
    this.joyBase.style.top = `${oy}px`;
    this.joyBase.classList.add('active');
  }

  private hideFloatingJoy(): void {
    if (this.joyBase) this.joyBase.classList.remove('active');
    if (this.joyKnob) this.joyKnob.style.transform = 'translate(-50%, -50%)';
  }

  private clearDragReset(): void {
    if (this.dragResetTimer !== null) clearTimeout(this.dragResetTimer);
    this.dragResetTimer = null;
  }

  /** Bersihkan state sentuhan tertinggal (touch cancel dari OS tidak terkirim saat app ke background). */
  public reset(): void {
    this.clearDragReset();
    this.joyTouchId = null;
    this.lookTouchId = null;
    this.joyActivated = false;
    this.pinchDist = 0;
    this.touchDragDist = 0;
    this.panDragDist = 0;
    this.host.setJoystick(0, 0);
    this.host.wasDragging = false;
    this.hideFloatingJoy();
  }

  private mapTouch(t: Touch) {
    return document.body.classList.contains('auto-landscape-rotated')
      ? { x: t.clientY, y: window.innerWidth - t.clientX, w: window.innerHeight, h: window.innerWidth }
      : { x: t.clientX, y: t.clientY, w: window.innerWidth, h: window.innerHeight };
  }

  private updateFloatingJoy(touch: Touch): void {
    const pt = this.mapTouch(touch);
    let dx = pt.x - this.joyOriginX;
    let dy = pt.y - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    if (!this.joyActivated) {
      if (Math.hypot(pt.x - this.joyStartX, pt.y - this.joyStartY) < JOYSTICK_ACTIVATION_DISTANCE) return;
      this.joyActivated = true;
      this.host.wasDragging = true;
      const clamped = clampFloatingJoyOrigin(this.joyOriginX, this.joyOriginY, pt.w, pt.h);
      this.showFloatingJoy(clamped.x, clamped.y);
    }
    if (dist > 56) {
      dx = (dx / dist) * 56;
      dy = (dy / dist) * 56;
    }
    this.host.setJoystick(dx / 56, dy / 56);
    this.host.clearWalkTarget();
    if (this.joyKnob) {
      this.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  }

  // Bind floating joystick (left half) + 1-finger 360° orbit (right half) + 2-finger pinch zoom directly on canvas!
  private bindOrbitSurface(surface: HTMLElement): void {
    surface.style.touchAction = 'none';
    const touchOpts: AddEventListenerOptions = this.signal ? { passive: false, signal: this.signal } : { passive: false };
    const endOpts: AddEventListenerOptions | undefined = this.signal ? { signal: this.signal } : undefined;
    surface.addEventListener('touchstart', (e) => {
      if (!this.host.enabled) return;
      // Touches on HUD buttons are unrelated to a gesture on the canvas.
      const touches = e.targetTouches;
      this.clearDragReset();
      if (touches.length === e.changedTouches.length) this.host.wasDragging = false;
      if (this.pinchDist > 0) {
        e.preventDefault();
        return;
      }
      if (touches.length === 2) {
        const handedness = getControlHandedness();
        const mapped = [this.mapTouch(touches[0]), this.mapTouch(touches[1])];
        if (shouldStartPinchZoom(mapped, this.joyTouchId, this.host.photoMode, this.joyActivated, handedness)) {
          e.preventDefault();
          if (this.joyTouchId !== null) {
            // Lepas touch joystick yang belum diseret aktif (atau di Mode Foto) agar cubit 2 jari mulus tanpa gerak nyangkut.
            this.joyTouchId = null;
            this.joyActivated = false;
            this.host.setJoystick(0, 0);
            this.hideFloatingJoy();
          }
          this.lookTouchId = null;
          this.host.wasDragging = true;
          this.pinchDist = Math.hypot(
            touches[0].clientX - touches[1].clientX,
            touches[0].clientY - touches[1].clientY
          );
          return;
        }
      }
      const handedness = getControlHandedness();
      for (const t of Array.from(e.changedTouches)) {
        const pt = this.mapTouch(t);
        const isJoyHalf = isJoystickZoneX(pt.x, pt.w, handedness);
        if (isJoyHalf && this.joyTouchId === null) {
          this.joyTouchId = t.identifier;
          this.joyStartX = pt.x;
          this.joyStartY = pt.y;
          if (getJoystickMode() === 'fixed') {
            // Mode Tetap: joystick terkunci di pojok sesuai handedness & langsung tampil.
            const fixed = computeFixedJoystickOrigin(pt.w, pt.h, handedness);
            this.joyOriginX = fixed.x;
            this.joyOriginY = fixed.y;
            this.showFloatingJoy(fixed.x, fixed.y);
          } else {
            this.joyOriginX = pt.x;
            this.joyOriginY = pt.y;
          }
          this.lastPanX = pt.x;
          this.lastPanY = pt.y;
          this.panDragDist = 0;
          this.joyActivated = false;
        } else if (this.lookTouchId === null && t.identifier !== this.joyTouchId) {
          this.lookTouchId = t.identifier;
          this.lastLookX = pt.x;
          this.lastLookY = pt.y;
          this.touchDragDist = 0;
        }
      }
    }, touchOpts);

    surface.addEventListener('touchmove', (e) => {
      if (!this.host.enabled) return;
      const touches = e.targetTouches;
      if (this.pinchDist > 0) {
        e.preventDefault();
        if (touches.length !== 2) return;
        const curDist = Math.hypot(
          touches[0].clientX - touches[1].clientX,
          touches[0].clientY - touches[1].clientY
        );
        if (this.host.photoMode) {
          this.host.photoZoom(Math.exp(-(curDist - this.pinchDist) * 0.004));
        } else {
          this.host.clearZoomTarget();
          this.host.isoZoom = Math.max(0.38, Math.min(1.85, this.host.isoZoom - (curDist - this.pinchDist) * 0.004));
        }
        this.pinchDist = curDist;
        this.host.wasDragging = true;
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyTouchId) {
          if (this.host.photoMode) {
            const pt = this.mapTouch(t);
            const dx = pt.x - this.lastPanX;
            const dy = pt.y - this.lastPanY;
            this.lastPanX = pt.x;
            this.lastPanY = pt.y;
            this.panDragDist += Math.hypot(dx, dy);
            if (this.panDragDist > 4) {
              e.preventDefault();
              this.host.wasDragging = true;
              this.host.photoPanPixels(dx, dy);
            }
          } else {
            this.updateFloatingJoy(t);
            if (this.joyActivated) e.preventDefault();
          }
        } else if (t.identifier === this.lookTouchId) {
          const pt = this.mapTouch(t);
          const dx = pt.x - this.lastLookX;
          const dy = pt.y - this.lastLookY;
          this.lastLookX = pt.x;
          this.lastLookY = pt.y;
          this.touchDragDist += Math.hypot(dx, dy);
          if (this.touchDragDist > 5) {
            e.preventDefault();
            this.host.wasDragging = true;
            const sens = getCameraSensitivity();
            const invertY = getCameraInvertY();
            if (this.host.photoMode) {
              this.host.photoOrbit(
                -scaleCameraYawDelta(dx, 0.0065, sens),
                scaleCameraPitchDelta(dy, 0.0045, sens, invertY)
              );
            } else {
              this.host.cancelAutoCamera();
              if (this.host.cameraMode === 'isometric') {
                this.host.isoYaw -= scaleCameraYawDelta(dx, 0.008, sens);
                this.host.isoPitch = Math.max(
                  0.28,
                  Math.min(1.18, this.host.isoPitch + scaleCameraPitchDelta(dy, 0.0055, sens, invertY))
                );
              } else {
                this.host.yaw -= scaleCameraYawDelta(dx, 0.0065, sens);
                this.host.pitch = Math.max(
                  -0.75,
                  Math.min(0.35, this.host.pitch - scaleCameraPitchDelta(dy, 0.006, sens, invertY))
                );
              }
            }
          }
        }
      }
    }, touchOpts);

    const endTouch = (e: TouchEvent) => {
      const touches = e.targetTouches;
      if (touches.length < 2) this.pinchDist = 0;
      else if (touches.length === 2 && this.pinchDist > 0) {
        this.pinchDist = Math.hypot(
          touches[0].clientX - touches[1].clientX,
          touches[0].clientY - touches[1].clientY
        );
      }
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyTouchId) {
          this.joyTouchId = null;
          this.host.setJoystick(0, 0);
          this.joyActivated = false;
          this.hideFloatingJoy();
        }
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
      // Keep click suppression throughout the whole gesture, including pinch and
      // simultaneous walk/orbit. Only the final canvas finger may release it.
      if (e.targetTouches.length === 0) {
        this.clearDragReset();
        if (this.host.wasDragging) {
          this.dragResetTimer = setTimeout(() => {
            this.dragResetTimer = null;
            this.host.wasDragging = false;
          }, DRAG_CLICK_GUARD_MS);
        }
      }
    };
    surface.addEventListener('touchend', endTouch, endOpts);
    surface.addEventListener('touchcancel', endTouch, endOpts);
  }
}
