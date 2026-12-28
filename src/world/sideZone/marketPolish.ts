import * as THREE from 'three';
import { Kit } from './gardenKit.ts';
import { MARKET_PATIO_WIDTH, MARKET_PATIO_DEPTH } from './marketGround.ts';

export function patioTiles() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ae927d';
  ctx.fillRect(0, 0, 256, 256);
  const shades = ['#dfc2a1', '#e5ccaf', '#ecd3b4', '#e4c6a1', '#dbbfa3'];
  for (let i = 0; i < 16; i++) {
    const x = (i%4)*64, y = Math.floor(i/4)*64;
    ctx.fillStyle = '#fae3be';
    ctx.beginPath();
    ctx.roundRect(x+1, y+1, 62, 62, 6);
    ctx.fill();
    ctx.fillStyle = shades[(i*3)%5];
    ctx.beginPath();
    ctx.roundRect(x+1, y+3, 62, 60, 5);
    ctx.fill();
  }
  for (const x of [64, 192]) for (const y of [64, 192]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI/4);
    ctx.fillStyle = '#b97553';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = '#ffdeb0';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.fillStyle = '#537f70';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(MARKET_PATIO_WIDTH/2, MARKET_PATIO_DEPTH/2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// A chamfered profile shared by all curb instances. Keep the original footprint.
export function curbStone() {
  const profile = new THREE.Shape();
  profile.moveTo(-0.12, -0.09);
  profile.lineTo(0.12, -0.09);
  profile.lineTo(0.12, 0.055);
  profile.lineTo(0.085, 0.09);
  profile.lineTo(-0.085, 0.09);
  profile.lineTo(-0.12, 0.055);
  profile.closePath();
  return new THREE.ExtrudeGeometry(profile, { depth: 0.95, bevelEnabled: false })
    .translate(0, 0, -0.475).rotateY(Math.PI/2);
}

export function marketMarkings(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.name = 'market-road-markings';
  const kit = new Kit(group, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  function stripe(x: number, y: number, z: number, width: number, depth: number) {
    const w = width/2, h = depth/2, r = 0.07;
    const shape = new THREE.Shape();
    shape.moveTo(-w+r, -h);
    shape.lineTo(w-r, -h);
    shape.quadraticCurveTo(w, -h, w, -h+r);
    shape.lineTo(w, h-r);
    shape.quadraticCurveTo(w, h, w-r, h);
    shape.lineTo(-w+r, h);
    shape.quadraticCurveTo(-w, h, -w, h-r);
    shape.lineTo(-w, -h+r);
    shape.quadraticCurveTo(-w, -h, -w+r, -h);
    kit.add(new THREE.ShapeGeometry(shape, 3), 0xfff0d6, x, y, z, -Math.PI/2);
  }
  for (let x = -24.75; x <= 24.75; x += 4.5) {
    if (Math.abs(x) >= 3.5) stripe(x, 0.032, 11.25, 2.2, 0.2);
  }
  for (let i = 0; i < 6; i++) {
    const z = 8.75+i;
    stripe(0, 0.034, z, 2.8, 0.46);
    for (const side of [-1, 1]) {
      kit.add(new THREE.PlaneGeometry(0.14, 0.14), 0xf3bc65, side*1.65, 0.034, z, -Math.PI/2, Math.PI/4, 0);
    }
  }
  kit.finish();
  group.updateMatrix();
  group.matrixAutoUpdate = false;
  scene.add(group);
}

export function snowSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, 'white');
  glow.addColorStop(0.38, 'rgba(255,255,255,0.95)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}
