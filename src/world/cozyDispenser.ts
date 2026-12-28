import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import { makeCanvasTexture } from './kosUtils.ts';

function waterLabel(): THREE.Mesh {
  const map = makeCanvasTexture(256, 96, ctx => {
    ctx.fillStyle = '#ffefc9';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#246257';
    ctx.fillRect(0, 0, 256, 6);
    ctx.fillRect(0, 90, 256, 6);
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AIR MINUM', 148, 59, 184);
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? '#57966b' : '#246257';
      ctx.beginPath();
      ctx.ellipse(32 + side * 9, 47 + side * 6, 8, 18, side * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), new THREE.MeshStandardMaterial({ map }));
  label.position.set(0, 0.89, 0.182);
  return label;
}

export function buildCozyDispenser(parent: THREE.Group): void {
  const body = new ColoredParts();
  const teak = 0xb67141, honey = 0xe6ae68, sage = 0x83b7a1, deep = 0x245553;
  body.box(deep, 0.32, 0.11, 0.32, 0, 0.055, 0);
  body.box(teak, 0.38, 0.05, 0.38, 0, 0.125, 0);
  body.box(sage, 0.36, 0.82, 0.36, 0, 0.56, 0);
  body.box(honey, 0.39, 0.045, 0.39, 0, 0.99, 0);
  body.box(deep, 0.285, 0.27, 0.012, 0, 0.685, 0.182);
  body.box(honey, 0.3, 0.025, 0.09, 0, 0.545, 0.21);
  body.box(deep, 0.26, 0.01, 0.07, 0, 0.56, 0.21);
  for (const side of [-1, 1]) {
    body.box(teak, 0.023, 0.82, 0.03, side * 0.168, 0.56, 0.181);
    body.box(0xffebc2, 0.048, 0.04, 0.065, side * 0.069, 0.749, 0.213);
    body.box(0xf5d195, 0.026, 0.045, 0.026, side * 0.069, 0.715, 0.231);
    body.box(side < 0 ? 0xe86144 : 0x46b6e9, 0.053, 0.025, 0.064, side * 0.069, 0.78, 0.218);
  }
  for (let i = 0; i < 3; i++) body.box(deep, 0.17, 0.012, 0.006, 0, 0.235 + i * 0.032, 0.181);
  body.add(new THREE.CylinderGeometry(0.085, 0.108, 0.05, 10), deep, 0, 1.037, 0);
  const cabinet = new THREE.Mesh(body.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  cabinet.castShadow = cabinet.receiveShadow = true;

  // One continuous profile for the neck, shoulders and raised ribs.
  const profile = [
    [0.056, 1.05], [0.056, 1.09], [0.145, 1.17], [0.15, 1.2], [0.142, 1.215],
    [0.142, 1.42], [0.15, 1.435], [0.15, 1.465], [0.142, 1.48], [0.138, 1.51],
    [0.118, 1.53], [0, 1.53],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  const jug = new THREE.Mesh(new THREE.LatheGeometry(profile, 10), new THREE.MeshStandardMaterial({
    color: 0x46c4de, roughness: 0.24, transparent: true, opacity: 0.78, depthWrite: false,
  }));
  parent.add(cabinet, waterLabel(), jug);
}
