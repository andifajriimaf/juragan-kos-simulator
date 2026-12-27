import * as THREE from 'three';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import { OWNER_ROOM_HALF_DEPTH } from '../game/core/ownerRoom.ts';
import { toStagePoint } from './interactions/touchPick';

export function decorCamera(room: OwnerRoomScene, width: number, center: THREE.Vector3,
  canvas: HTMLCanvasElement, ui: HTMLElement, signal: AbortSignal, invalidate: () => void,
  stopDrag: () => void) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  const target = center.clone();
  const tilt = Math.PI / 6;
  let yaw = Math.PI / 4;
  function resize() {
    const h = Math.max(1, canvas.clientHeight);
    const aspect = Math.max(1, canvas.clientWidth) / h;
    const x = Math.sin(yaw), z = Math.cos(yaw);
    // Project the floor diagonal and 3 m walls, reserving space for both toolbars.
    const diagonal = (width + 2 * OWNER_ROOM_HALF_DEPTH) / Math.SQRT2;
    const height = diagonal * Math.sin(tilt) + 3 * Math.cos(tilt);
    const half = Math.max(height / Math.max(0.9, 2 - 244 / h), (diagonal + 0.5) / (2 * aspect));
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.position.set(x, Math.tan(tilt), z).multiplyScalar(20).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    room.setDecorView(x, z);
    invalidate();
  }
  function turn(direction: number) {
    stopDrag();
    yaw += direction * Math.PI / 2;
    resize();
  }
  const fingers = new Map<number, THREE.Vector2>();
  let pan = false, distance = 0;
  function coords(e: PointerEvent) {
    const p = toStagePoint(e.clientX, e.clientY, document.body.classList.contains('auto-landscape-rotated'),
      window.innerWidth, window.innerHeight);
    return new THREE.Vector2(p.x, p.y);
  }
  function span() {
    const [a, b] = fingers.values();
    return Math.max(1, a.distanceTo(b));
  }
  const options = { capture: true, signal };
  ui.addEventListener('pointerdown', e => {
    if (e.target !== ui || e.button !== 0) return;
    if (fingers.size >= 2) { e.stopImmediatePropagation(); return; }
    fingers.set(e.pointerId, coords(e));
    ui.setPointerCapture(e.pointerId);
    if (fingers.size === 2) {
      stopDrag();
      pan = true;
      distance = span();
      e.stopImmediatePropagation();
    }
  }, options);
  ui.addEventListener('pointermove', e => {
    const old = fingers.get(e.pointerId);
    if (!old || !pan) return;
    const next = coords(e);
    fingers.set(e.pointerId, next);
    if (fingers.size === 2) {
      const d = span();
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * d / distance, 1, 3);
      distance = d;
      if (camera.zoom === 1) target.copy(center);
    } else {
      const scale = 2 * camera.top / (camera.zoom * Math.max(1, canvas.clientHeight));
      const dx = (old.x - next.x) * scale, dz = (old.y - next.y) * scale / Math.sin(tilt);
      target.x = THREE.MathUtils.clamp(target.x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
        center.x - width / 2, center.x + width / 2);
      target.z = THREE.MathUtils.clamp(target.z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
        center.z - OWNER_ROOM_HALF_DEPTH, center.z + OWNER_ROOM_HALF_DEPTH);
    }
    resize();
  }, options);
  ui.addEventListener('lostpointercapture', e => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pan = false;
  }, options);
  return { camera, turn, resize, startPan: () => { pan = true; } };
}
