import type { InputHost } from './inputHost';
import {
  getCameraInvertY,
  getCameraSensitivity,
  scaleCameraPitchDelta,
  scaleCameraYawDelta,
} from '../ui/settings/touchControlsPref.ts';

/** Keyboard keys, wheel zoom and mouse-drag camera orbit. */
export function bindDesktopInput(
  host: InputHost,
  dom: HTMLElement,
  keys: Set<string>,
  signal?: AbortSignal
) {
  const opts = signal ? { signal } : undefined;
  window.addEventListener('keydown', (e) => {
    if (!host.enabled) return;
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
    keys.add(e.code);
  }, opts);
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  }, opts);
  window.addEventListener('blur', () => {
    keys.clear();
  }, opts);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) keys.clear();
  }, opts);

  // Mouse wheel zoom in BOTH isometric and third_person modes
  dom.style.touchAction = 'none';
  dom.addEventListener(
    'wheel',
    (e) => {
      if (!host.enabled) return;
      e.preventDefault();
      if (host.photoMode) {
        // Mode Foto: gulir jauhkan, gulir dekat mendekatkan titik fokus.
        host.photoZoom(Math.exp(e.deltaY * 0.0012));
        return;
      }
      host.clearZoomTarget();
      host.isoZoom = Math.max(0.38, Math.min(1.85, host.isoZoom + e.deltaY * 0.0009));
    },
    signal ? { passive: false, signal } : { passive: false }
  );

  // Prevent context menu on right-click drag
  dom.addEventListener('contextmenu', (e) => e.preventDefault(), opts);

  // Drag (left or right mouse button) to orbit/tilt camera in BOTH isometric and third_person modes!
  let dragging = false;
  let dragDist = 0;
  let lastX = 0;
  let lastY = 0;
  dom.addEventListener('mousedown', (e) => {
    if (!host.enabled) return;
    if (e.button === 0 || e.button === 2) {
      dragging = true;
      dragDist = 0;
      host.wasDragging = false;
      lastX = e.clientX;
      lastY = e.clientY;
    }
  }, opts);
  window.addEventListener('mousemove', (e) => {
    if (!host.enabled || !dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    dragDist += Math.hypot(dx, dy);
    if (dragDist > 6) {
      host.wasDragging = true;
    }
    if (host.photoMode) {
      if (dragDist > 4) {
        const sens = getCameraSensitivity();
        const invertY = getCameraInvertY();
        host.photoOrbit(
          -scaleCameraYawDelta(dx, 0.0065, sens),
          scaleCameraPitchDelta(dy, 0.0045, sens, invertY)
        );
      }
    } else if (host.cameraMode === 'isometric') {
      if (dragDist > 4) {
        const sens = getCameraSensitivity();
        const invertY = getCameraInvertY();
        host.cancelAutoCamera();
        host.isoYaw -= scaleCameraYawDelta(dx, 0.0065, sens);
        host.isoPitch = Math.max(
          0.36,
          Math.min(1.12, host.isoPitch + scaleCameraPitchDelta(dy, 0.0045, sens, invertY))
        );
      }
    } else {
      const sens = getCameraSensitivity();
      const invertY = getCameraInvertY();
      host.cancelAutoCamera();
      host.yaw -= scaleCameraYawDelta(dx, 0.0045, sens);
      host.pitch = Math.max(
        -0.75,
        Math.min(0.3, host.pitch - scaleCameraPitchDelta(dy, 0.0045, sens, invertY))
      );
    }
  }, opts);
  window.addEventListener('mouseup', () => {
    dragging = false;
    if (host.wasDragging) {
      // Reset flag right after click event finishes propagating
      setTimeout(() => {
        host.wasDragging = false;
      }, 40);
    }
  }, opts);
}
