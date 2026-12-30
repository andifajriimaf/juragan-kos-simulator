import * as THREE from 'three';
import { makeCanvasTexture, tagInteractable } from './kosUtils.ts';

export interface LaundrySign {
  root: THREE.Group;
  board: THREE.Mesh;
  initialized: boolean;
}

/** Kedua sisi dicetak pada satu tekstur. Hanya papan yang berputar pada sumbu mendatar. */
export function buildLaundrySign(premium: boolean): LaundrySign {
  const root = new THREE.Group();
  if (premium) root.position.set(-0.02, 1.48, 4.04);
  else {
    root.position.set(-2.92, 1.56, 1.55);
    root.rotation.y = -Math.PI / 2;
  }
  const map = makeCanvasTexture(512, 128, (ctx) => {
    for (let i = 0; i < 2; i++) {
      const left = 256 * i;
      ctx.fillStyle = '#663e2a';
      ctx.beginPath();
      ctx.roundRect(left + 1, 1, 254, 126, 17);
      ctx.fill();
      ctx.fillStyle = '#ffe2ae';
      ctx.beginPath();
      ctx.roundRect(left + 6, 6, 244, 116, 13);
      ctx.fill();
      ctx.fillStyle = i ? '#13654e' : '#9c3933';
      ctx.beginPath();
      ctx.roundRect(left + 11, 11, 234, 106, 10);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff6df';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('L A U N D R Y', left + 128, 43);
      ctx.font = 'bold 57px sans-serif';
      ctx.fillText(i ? 'BUKA' : 'TUTUP', left + 128, 98);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.54,-0.27,0, 0.54,-0.27,0, 0.54,0.27,0, -0.54,0.27,0,
    -0.54,-0.27,0, 0.54,-0.27,0, 0.54,0.27,0, -0.54,0.27,0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0,0, 0.5,0, 0.5,1, 0,1,
    0.5,1, 1,1, 1,0, 0.5,0,
  ], 2));
  geometry.setIndex([0,1,2, 0,2,3, 4,6,5, 4,7,6]);
  geometry.computeBoundingSphere();
  const board = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, alphaTest: 0.45 }));
  const cord = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.49, 0, -0.02), new THREE.Vector3(0, 0.62, -0.29),
    new THREE.Vector3(0.49, 0, -0.02),
  ]), new THREE.LineBasicMaterial({ color: 0x593726 }));
  root.add(board, cord);
  tagInteractable(root, { id: 'laundry_sign', kind: 'laundry_sign', label: 'Papan Laundry' });
  return { root, board, initialized: false };
}

export function stepLaundrySign(sign: LaundrySign, open: boolean, dt: number): void {
  const target = open ? Math.PI : 0;
  const x = sign.board.rotation.x;
  if (!sign.initialized) {
    sign.board.rotation.x = target;
    sign.initialized = true;
  } else if (x !== target) {
    const step = dt * Math.PI / 0.38;
    sign.board.rotation.x = open ? Math.min(target, x + step) : Math.max(target, x - step);
  }
}
