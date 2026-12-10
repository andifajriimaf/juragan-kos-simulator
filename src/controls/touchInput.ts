import type { InputHost } from './inputHost';

/** Floating joystick (left half), 1-finger orbit (right half) and 2-finger pinch zoom on the canvas. */
export function bindTouchInput(host: InputHost, dom: HTMLElement, signal?: AbortSignal) {
  let joyTouchId: number | null = null;
  let lookTouchId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;

  const joyBase = document.getElementById('joystick-base');
  const joyKnob = document.getElementById('joystick-knob');
  const lookZone = document.getElementById('touch-look-zone');

  // Dynamic floating joystick: touch & drag anywhere on the left half of the screen!
  // Quick taps (< 7px) still pass through cleanly to 3D object interaction.
  const maxR = 56;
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
      host.wasDragging = true;
      showFloatingJoy(joyOriginX, joyOriginY);
    }
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    host.setJoystick(dx / maxR, dy / maxR);
    host.clearWalkTarget();
    if (joyKnob) {
      joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  };

  // Bind floating joystick (left half) + 1-finger 360° orbit (right half) + 2-finger pinch zoom directly on canvas!
  const bindOrbitSurface = (surface: HTMLElement) => {
    surface.style.touchAction = 'none';
    let pinchDist = 0;
    let touchDragDist = 0;

    const touchOpts: AddEventListenerOptions = signal ? { passive: false, signal } : { passive: false };
    const endOpts: AddEventListenerOptions | undefined = signal ? { signal } : undefined;
    surface.addEventListener('touchstart', (e) => {
      if (!host.enabled) return;
      if (e.touches.length === 2 && joyTouchId === null) {
        e.preventDefault();
        lookTouchId = null;
        host.wasDragging = true;
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        const pt = mapTouch(t);
        const isLeftHalf = pt.x < pt.w * 0.48;
        if (isLeftHalf && joyTouchId === null) {
          joyTouchId = t.identifier;
          joyOriginX = pt.x;
          joyOriginY = pt.y;
          joyActivated = false;
          host.wasDragging = false;
        } else if (lookTouchId === null && t.identifier !== joyTouchId) {
          lookTouchId = t.identifier;
          lastLookX = pt.x;
          lastLookY = pt.y;
          touchDragDist = 0;
          host.wasDragging = false;
        }
      }
    }, touchOpts);

    surface.addEventListener('touchmove', (e) => {
      if (!host.enabled) return;
      if (e.touches.length === 2 && joyTouchId === null) {
        e.preventDefault();
        const curDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        if (pinchDist > 0) {
          host.isoZoom = Math.max(0.38, Math.min(1.85, host.isoZoom - (curDist - pinchDist) * 0.004));
        }
        pinchDist = curDist;
        host.wasDragging = true;
        return;
      }
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) {
          updateFloatingJoy(t);
          if (joyActivated) e.preventDefault();
        } else if (t.identifier === lookTouchId) {
          const pt = mapTouch(t);
          const dx = pt.x - lastLookX;
          const dy = pt.y - lastLookY;
          lastLookX = pt.x;
          lastLookY = pt.y;
          touchDragDist += Math.hypot(dx, dy);
          if (touchDragDist > 5) {
            e.preventDefault();
            host.wasDragging = true;
            host.cancelAutoCamera();
            if (host.cameraMode === 'isometric') {
              host.isoYaw -= dx * 0.008;
              host.isoPitch = Math.max(0.28, Math.min(1.18, host.isoPitch + dy * 0.0055));
            } else {
              host.yaw -= dx * 0.0065;
              host.pitch = Math.max(-0.75, Math.min(0.35, host.pitch - dy * 0.006));
            }
          }
        }
      }
    }, touchOpts);

    const endTouch = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchDist = 0;
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          host.setJoystick(0, 0);
          const wasActive = joyActivated;
          joyActivated = false;
          hideFloatingJoy();
          if (wasActive) {
            setTimeout(() => {
              host.wasDragging = false;
            }, 80);
          }
        }
        if (t.identifier === lookTouchId) {
          lookTouchId = null;
          if (host.wasDragging) {
            setTimeout(() => {
              host.wasDragging = false;
            }, 80);
          }
        }
      }
    };
    surface.addEventListener('touchend', endTouch, endOpts);
    surface.addEventListener('touchcancel', endTouch, endOpts);
  };

  bindOrbitSurface(dom);
  if (lookZone) {
    // Let touches pass through directly to canvas so tap-to-walk & 360° orbit never conflict!
    lookZone.style.pointerEvents = 'none';
  }
}
