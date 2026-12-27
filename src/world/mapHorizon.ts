import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_CENTER_Z } from '../game/core/streetLayout.ts';
import { MARKET_TRAFFIC_PROFILE, STREET_TRAFFIC_PROFILE } from './roadTraffic.ts';

// Portal berada di luar batas berjalan. Sisakan ruang untuk separuh panjang mobil
// di belakang dinding gelap sebelum kendaraan dipindah ke sisi berlawanan.
export const HORIZONS = {
  kos: { z: ROAD_CENTER_Z, mouth: 39, end: STREET_TRAFFIC_PROFILE.wrapX - 3, half: 7.1 },
  market: { z: 11.25, mouth: 25, end: MARKET_TRAFFIC_PROFILE.wrapX - 3, half: 4.1 },
  garden: { z: 7.8, mouth: 24, end: 31, half: 3.35 },
} as const;

// Perpanjang tanah melewati kabut tanpa mengubah fase maupun ukuran tekstur semula.
export function horizonGround(width: number, depth: number) {
  const plane = new THREE.PlaneGeometry(width * 5, depth * 5);
  const uv = plane.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 5 - 2, uv.getY(i) * 5 - 2);
  }
  return plane;
}

function tint(g: THREE.BufferGeometry, hex: number) {
  const color = new THREE.Color(hex);
  const count = g.getAttribute('position').count;
  const rgb = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  return g;
}

function batch(scene: THREE.Scene, name: string, parts: THREE.BufferGeometry[]) {
  const mesh = new THREE.Mesh(mergeGeometries(parts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }));
  for (const part of parts) part.dispose();
  mesh.name = name;
  mesh.userData.noOcclusion = true;
  scene.add(mesh);
  return mesh;
}

/** Latar statis berlapis dan rumpun yang bergoyang bersama, tanpa collider. */
export function buildMapHorizon(scene: THREE.Scene, zone: keyof typeof HORIZONS) {
  const { z, mouth, end, half } = HORIZONS[zone];
  const land: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const shade: THREE.BufferGeometry[] = [];
  const depth = end - mouth;
  const height = zone === 'garden' ? 3.6 : 4.6;
  function block(x: number, y: number, dz: number, w: number, h: number, d: number, color: number, tilt = 0) {
    land.push(tint(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z + dz), color));
  }
  function hill(x: number, cz: number, w: number, h: number, d: number, color: number) {
    land.push(tint(new THREE.SphereGeometry(1, 12, 5).scale(w, h, d).translate(x, -0.7, cz), color));
  }

  for (const side of [-1, 1]) {
    const front = side * mouth;
    const center = side * (mouth + depth / 2);
    // Talud, balok batu dan lis bata hangat di bawah jalur hijau.
    block(center, height + 0.65, 0, depth + 0.2, 1.3, half * 2 + 4, 0x837967);
    block(front, height + 0.25, 0, 0.55, 0.54, half * 2 + 3.6, 0xd6b580);
    block(front, height + 1.23, 0, 0.7, 0.22, half * 2 + 4.1, 0xb4744c);
    block(side * end, height / 2, 0, 0.15, height, half * 2, 0x101920);
    // Punggung bukit dan sulur menutupi garis lurus atap.
    hill(side * (end + 5), z, 5.2, height + 4.5, half + 6, 0x749951);
    for (let j = -Math.floor(half + 1); j <= half + 1; j++) {
      const drop = 0.48 + 0.27 * Math.cos(j * 1.8 + side);
      land.push(tint(new THREE.SphereGeometry(1, 8, 5).scale(1.8, drop + 0.4, 1.25)
        .translate(front + side, height + 1.58, z + j), j % 2 ? 0x669549 : 0x547f42));
      for (let k = 0; k < 3; k++) {
        land.push(tint(new THREE.SphereGeometry(1, 6, 4).scale(0.25, drop * 0.55, 0.28)
          .translate(front - side * 0.42, height + 1.46 - k * drop * 0.47, z + j + 0.1 * k),
          k % 2 ? 0x79aa49 : 0x94bb54));
      }
    }
    for (const flank of [-1, 1]) {
      const edge = flank * (half + 0.75);
      block(center, height / 2, edge, depth, height, 1.5, 0x736c61);
      block(front, height / 2, edge, 0.48, height, 1.6, 0xba9c74);
      block(front, height - 0.45, flank * (half - 0.35), 0.43, 0.7, 1.85, 0xd6b580, flank * 0.78);
      block(front, 0.48, edge, 0.66, 0.96, 1.84, 0x786657);
      for (const y of [1.1, 2.9, height - 0.1]) {
        block(front, y, edge, 0.55, 0.16, 1.68, 0x977555);
      }
      block(front, 2.15, edge, 0.68, 0.79, 0.44, 0x594232);
      lamps.push(new THREE.BoxGeometry(0.09, 0.53, 0.29)
        .translate(front - side * 0.35, 2.15, z + edge));
      hill(side * (mouth + 6), z + flank * (half + 12), 10, 9 + flank, 11.8, 0x759d53);
      for (let j = 0; j < 10; j++) {
        const x = side * (mouth - 1.8 + Math.sin(j * 3.3));
        const cz = z + flank * (half + 1.65 + j * 1.4);
        const h = 1.1 + 0.65 * Math.cos(j * 2.5 + side);
        leaves.push(tint(new THREE.SphereGeometry(1, 7, 4).scale(1.2, h, 1.1)
          .translate(x, 0, cz), j % 2 ? 0x649443 : 0x8db64d));
      }
    }
    // Bayangan bertahap menyamarkan kendaraan sebelum melewati dinding belakang.
    for (let i = 1; i <= 10; i++) {
      shade.push(new THREE.PlaneGeometry(half * 2, height).rotateY(-side * Math.PI / 2)
        .translate(side * (mouth + depth * i / 11), height / 2, z));
    }
    for (let i = -5; i <= 5; i++) {
      const offset = i * 10;
      hill(offset, side * (48 + 4 * Math.sin(i)), 13, 8 + 4 * Math.cos(i * 1.7 + side), 13, 0x638d74);
      hill(side * (mouth + 19), offset, 14, 10 + 4 * Math.sin(i + side), 13, 0x547f68);
    }
  }
  batch(scene, 'village-hills', land);
  const lanterns = new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: 0xffdf93 }));
  for (const lamp of lamps) lamp.dispose();
  lanterns.name = 'village-portal-lights';
  lanterns.userData.noOcclusion = true;
  scene.add(lanterns);
  const shrubs = batch(scene, 'roadside-shrubs', leaves);
  shrubs.matrixAutoUpdate = false;
  shrubs.onBeforeRender = () => {
    shrubs.matrix.elements[4] = Math.sin(performance.now() * 0.0016) * 0.055;
    shrubs.matrixWorldNeedsUpdate = true;
  };
  const shadow = new THREE.Mesh(mergeGeometries(shade), new THREE.MeshBasicMaterial({
    color: 0x101920, transparent: true, opacity: 0.31, depthWrite: false,
  }));
  for (const plane of shade) plane.dispose();
  shadow.name = 'tunnel-shade';
  shadow.userData.noOcclusion = true;
  scene.add(shadow);
}
