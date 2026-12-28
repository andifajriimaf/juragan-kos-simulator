import * as THREE from 'three';
import { getPropTexture } from './propTextures';
import { makeCanvasTexture } from './kosUtils';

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
    ctx.fillText('TANAH DIJUAL', w / 2, 91, 318);
    ctx.fillStyle = '#335339';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(blockB ? 'Cocok Bangun Kos Blok B!' : 'LAHAN EKSPANSI', w / 2, 130, 305);
    if (!blockB) {
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Segera Hadir', w / 2, 161);
    }
  });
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
