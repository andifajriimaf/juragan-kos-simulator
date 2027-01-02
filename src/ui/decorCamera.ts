import * as THREE from 'three';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import { toStagePoint } from './interactions/touchPick';

export function decorCamera(room: OwnerRoomScene, width: number, depth: number, center: THREE.Vector3,
  canvas: HTMLCanvasElement, ui: HTMLElement, signal: AbortSignal, invalidate: () => void,
  stopDrag: () => void) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  const target = center.clone();
  let tilt = Math.PI / 5;
  let saved:{tilt:number;yaw:number;plan:boolean;zoom:number;target:THREE.Vector3}|undefined;
  function photoView(mode:'Masuk'|'Detail'|'Lebar'|'Rendah'|'Keluar'){
    stopDrag();
    if(mode==='Masuk')saved={tilt,yaw,plan,zoom:camera.zoom,target:target.clone()};
    if(mode==='Keluar'&&saved){
      ({tilt,yaw,plan}=saved);
      target.copy(saved.target);
      camera.zoom=saved.zoom;
      saved=undefined;
    }else{
      plan=false;
      tilt=mode==='Rendah'?.31:mode==='Lebar'?.81:Math.PI/5;
      if(mode!=='Masuk')camera.zoom=mode==='Detail'?2.65:mode==='Lebar'?1.32:1.85;
    }
    resize();
  }
  let yaw = Math.PI / 12;
  let plan = false;
  function resize() {
    const h = Math.max(1, canvas.clientHeight);
    const aspect = Math.max(1, canvas.clientWidth) / h;
    const x = plan ? 0 : Math.sin(yaw), z = plan ? 1 : Math.cos(yaw);
    const spanX = Math.abs(z) * width + Math.abs(x) * depth;
    const spanZ = Math.abs(x) * width + Math.abs(z) * depth;
    const height = plan ? depth : spanZ * Math.sin(tilt) + 3 * Math.cos(tilt);
    const half = Math.max(height / Math.max(0.9, 2 - (plan ? 260 : 202) / h), (spanX + 0.5) / (2 * aspect));
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    if (plan) {
      camera.up.set(0, 0, -1);
      camera.position.copy(target);
      camera.position.y += 20;
    } else {
      camera.up.set(0, 1, 0);
      camera.position.set(x, Math.tan(tilt), z).multiplyScalar(20).add(target);
    }
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    room.setDecorView(x, plan ? 0 : z);
    invalidate();
  }
  function turn(direction: number) {
    stopDrag();
    if (plan) {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom + direction * 0.5, 1, 3);
      if (camera.zoom === 1) target.copy(center);
    } else yaw += direction * Math.PI / (saved?18:4);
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
    if (!old) return;
    const next = coords(e);
    fingers.set(e.pointerId, next);
    if (!pan) return;
    if (fingers.size === 2) {
      const d = span();
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * d / distance, 1, 3);
      distance = d;
      if (camera.zoom === 1) target.copy(center);
    } else {
      const scale = 2 * camera.top / (camera.zoom * Math.max(1, canvas.clientHeight));
      const dx = (old.x - next.x) * scale, dz = (old.y - next.y) * scale / (plan ? 1 : Math.sin(tilt));
      const angle = plan ? 0 : yaw;
      target.x = THREE.MathUtils.clamp(target.x + dx * Math.cos(angle) + dz * Math.sin(angle),
        center.x - width / 2, center.x + width / 2);
      target.z = THREE.MathUtils.clamp(target.z - dx * Math.sin(angle) + dz * Math.cos(angle),
        center.z - depth / 2, center.z + depth / 2);
    }
    resize();
  }, options);
  ui.addEventListener('lostpointercapture', e => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pan = false;
  }, options);
  function setView(overhead: boolean, wall?: string, faceTurn = 0) {
    stopDrag();
    plan = overhead;
    camera.zoom = 1;
    target.copy(center);
    if (wall?.startsWith('partition-')) yaw = faceTurn * Math.PI / 2 + Math.PI / 12;
    else if (wall) yaw = wall.startsWith('right') ? -Math.PI / 5 :
      wall.startsWith('left') ? Math.PI / 5 : Math.PI / 12;
    resize();
  }
  function focus(x: number,z: number) {
    stopDrag();
    camera.zoom = 2;
    target.x=room.group.position.x+x;
    target.z=room.group.position.z+z;
    resize();
  }
  ui.addEventListener('wheel',e=>{
    if(e.target!==ui)return;
    e.preventDefault();
    camera.zoom=THREE.MathUtils.clamp(camera.zoom * Math.exp(-e.deltaY*.0015),1,3);
    if(camera.zoom===1)target.copy(center);
    resize();
  },{passive:false,signal});
  return { photoView,camera, focus, turn, resize, setView, startPan: () => { pan = true; } };
}
