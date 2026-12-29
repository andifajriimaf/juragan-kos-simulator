import * as THREE from 'three';
import { getPropTexture } from './propTextures.ts';
import { makeCanvasTexture } from './kosUtils.ts';

import { LAND_STATUS } from '../game/sideZone/leftLotExpansionRules.ts';

export function saleBoardTexture(blockB = false) {
  return makeCanvasTexture(384, 208, (ctx, w, h) => {
    ctx.fillStyle = '#ffedc4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#90552e';
    ctx.lineWidth = 12;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.lineWidth = 3;
    ctx.strokeRect(17, 17, w - 34, h - 34);
    for (const x of [30, w - 30]) {
      for (const y of [30, h - 30]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(x < w / 2 ? 1 : -1, y < h / 2 ? 1 : -1);
        ctx.fillStyle = '#4b7649';
        for (const angle of [0.12, 0.78, 1.44]) {
          ctx.beginPath();
          ctx.ellipse(14 * Math.cos(angle), 14 * Math.sin(angle), 14, 5, angle, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ad4522';
    ctx.font = 'bold 40px sans-serif';
    if (blockB) {
      ctx.fillText('TANAH DIJUAL', w / 2, 91, 318);
      ctx.fillStyle = '#335339';
      ctx.font = 'bold 23px sans-serif';
      ctx.fillText('Cocok Bangun Kos Blok B!', w / 2, 130, 305);
      return;
    }
    ctx.font = '900 52px sans-serif';
    ctx.fillText('LAHAN', w / 2, 97);
    ctx.fillStyle = ctx.strokeStyle = '#335339';
    ctx.font = 'bold 27px sans-serif';
    ctx.fillText(LAND_STATUS, w / 2 + 17, 151, 264);
    // Gembok vektor tetap terbaca tanpa font emoji.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(57, 135, 8, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ctx.fillRect(44, 135, 26, 18);
    ctx.fillStyle = '#ffda77';
    ctx.fillRect(55, 141, 4, 7);
  });
}

export function makeLockedSign() {
  const wood = new THREE.MeshStandardMaterial({ color: 0xaa6935, roughness: 0.9, map: getPropTexture('wood') });
  const board = new THREE.MeshStandardMaterial({ map: saleBoardTexture(), roughness: 0.55 });
  const box = new THREE.BoxGeometry();
  const face = new THREE.PlaneGeometry(2.26, 1.22);
  return (x: number, z: number, angle: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    pivot.rotation.y = angle;
    const frame = new THREE.InstancedMesh(box, wood, 3);
    const matrix = new THREE.Matrix4();
    frame.setMatrixAt(0, matrix.makeScale(0.12, 2.75, 0.12).setPosition(-0.88, 1.38, -0.1));
    frame.setMatrixAt(1, matrix.setPosition(0.88, 1.38, -0.1));
    frame.setMatrixAt(2, matrix.makeScale(2.35, 1.3, 0.09).setPosition(0, 2.28, 0));
    const label = new THREE.Mesh(face, board);
    label.position.set(0, 2.28, 0.055);
    pivot.add(frame, label);
    return pivot;
  };
}

// Batch each parcel separately so the laundry and Block B can replace their own fence.
export function makeLotFence() {
  const timber = new THREE.MeshStandardMaterial({ map: getPropTexture('wood'), roughness: 0.87 });
  const post = new THREE.BoxGeometry(0.17, 1.06, 0.17);
  const rail = new THREE.BoxGeometry(1, 0.105, 0.08);
  // Remove buried bottoms and end caps hidden inside posts.
  post.setIndex(Array.from(post.getIndex()?.array ?? []).filter((_, i) => i < 18 || i >= 24));
  rail.setIndex(Array.from(rail.getIndex()?.array ?? []).slice(12));
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  return (group: THREE.Group, cx: number, cz: number, width: number, depth: number, reverse = false) => {
    const front = cz + (reverse ? -depth : depth) / 2;
    const back = 2 * cz - front;
    const sides = Math.ceil((depth - 0.5) / 3.35) - 1;
    const posts = new THREE.InstancedMesh(post, timber, 10 + sides * 2);
    const rails = new THREE.InstancedMesh(rail, timber, 5);
    let n = 0;
    function upright(x: number, z: number) {
      posts.setMatrixAt(n, matrix.makeTranslation(x, 0.525, z));
      posts.setColorAt(n, tint.setHex(n % 3 ? 0xb37441 : 0xa36234));
      n++;
    }
    for (let i = -2; i <= 2; i++) {
      upright(cx + i * width / 4, front);
      upright(cx + i * width / 4, back);
    }
    for (const side of [-1, 1]) {
      const x = cx + side * width / 2;
      for (let i = 1; i <= sides; i++) upright(x, cz - depth / 2 + i * 3.35);
      rails.setMatrixAt(side < 0 ? 3 : 4, matrix.makeRotationY(Math.PI / 2)
        .scale(new THREE.Vector3(depth, 1, 1)).setPosition(x, 0.78, cz));
    }
    rails.setMatrixAt(0, matrix.makeScale(width, 1, 1).setPosition(cx, 0.78, front));
    rails.setMatrixAt(1, matrix.setPosition(cx, 0.42, front));
    rails.setMatrixAt(2, matrix.setPosition(cx, 0.78, back));
    for (let i = 0; i < 5; i++) rails.setColorAt(i, tint.setHex(0xd59a58));
    group.add(posts, rails);
  };
}
