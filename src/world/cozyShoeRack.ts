import * as THREE from 'three';
import { ColoredParts } from './coloredParts';
import { makeCanvasTexture } from './kosUtils';

function wovenMat() {
  return makeCanvasTexture(192, 112, (ctx, w, h) => {
    ctx.fillStyle = '#e5ac61';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#814624';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 2;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#36654c';
    ctx.fillRect(-55, -2, 106, 4);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(-32 + 18 * i, side * 11, 16 - i, 6, side * 0.83, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(90,44,15,0.14)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  });
}

// One rack and mat template for both blocks. Keep a separate batch per upgrade group.
export function makeRackRow() {
  const parts = new ColoredParts();
  for (const y of [0.16, 0.42, 0.68]) parts.box(0xe2a25c, 0.72, 0.04, 0.3, 0, y, 0);
  for (const side of [-1, 1]) parts.box(0xb56b39, 0.045, 0.58, 0.28, side * 0.34, 0.41, 0);
  for (const [x, y, color] of [[0.13, 0.19, 0xe8774d], [-0.13, 0.45, 0x599abe]]) {
    for (const dx of [-0.066, 0.066]) {
      const sole = new THREE.PlaneGeometry(0.11, 0.24).rotateX(-Math.PI / 2);
      parts.add(sole, 0x643e2a, x + dx, y, 0);
      const strap = new THREE.CylinderGeometry(0.055, 0.055, 0.11, 4, 1, true, -Math.PI / 2, Math.PI);
      parts.add(strap.rotateX(-Math.PI / 2), color, x + dx, y, 0.038);
    }
  }
  const rack = parts.finish();
  const mat = new THREE.PlaneGeometry(0.78, 0.46).rotateX(-Math.PI / 2);
  const teak = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const coir = new THREE.MeshStandardMaterial({ map: wovenMat(), roughness: 0.96 });
  return (target: THREE.Group, center: number, surfaceY: number) => {
    const racks = new THREE.InstancedMesh(rack, teak, 3);
    const mats = new THREE.InstancedMesh(mat, coir, 3);
    const transform = new THREE.Matrix4();
    for (let i = 0; i < 3; i++) {
      const x = center + (i - 1) * 4;
      const style = (i + (center ? 1 : 0) + (surfaceY > 3 ? 1 : 0)) % 3;
      racks.setMatrixAt(i, transform.makeRotationY(style === 1 ? Math.PI : 0)
        .setPosition(x - 1.18, surfaceY - 0.12, -3.18));
      mats.setMatrixAt(i, transform.makeRotationY(.035 * (style - 1))
        .setPosition(x, surfaceY + 0.009, -2.55));
      mats.setColorAt(i, new THREE.Color([0xfff9ec, 0xbfeddb, 0xffc5ae][style]));
    }
    racks.receiveShadow = mats.receiveShadow = true;
    target.add(racks, mats);
    target.visible = false;
  };
}
