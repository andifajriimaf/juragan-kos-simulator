import { trimScenery } from './sideZone/marketScenery.ts';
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

// Bake the soft gradient into the existing batches. Ground shrubs only need their upper half.
function foliage(parts: THREE.BufferGeometry[], x: number, y: number, z: number,
  w: number, h: number, d: number, color: number, ground = false) {
  const g = tint(new THREE.SphereGeometry(1, w > 0.5 ? 12 : 8, 5,
    0, Math.PI*2, 0, ground ? Math.PI/2 : Math.PI), color);
  const { position, color: rgb } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const light = 0.72 + 0.46 * position.getY(i);
    rgb.setXYZ(i, rgb.getX(i)*light, rgb.getY(i)*light, rgb.getZ(i)*(0.42+light*0.58));
  }
  parts.push(g.scale(w, h, d).translate(x, y, z));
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

// Garden-only: omit triangles completely below the opaque grass plane.
function discardBuried(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = g.index;
  if (!index) return g;
  const pos = g.attributes.position;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    if (Math.max(pos.getY(a),pos.getY(b),pos.getY(c)) >= -0.04) kept.push(a,b,c);
  }
  g.setIndex(kept);
  return g;
}

function gardenSectors(scene: THREE.Scene, name: string, parts: THREE.BufferGeometry[]): THREE.Mesh[] {
  // Two portal sides, not dozens of tiny meshes. Sort each by Z so a
  // contiguous draw-range trim can skip the off-screen ends of each buffer.
  const sides: THREE.BufferGeometry[][] = [[],[]];
  for (const part of parts) {
    part.computeBoundingBox();
    const box = part.boundingBox;
    const x = box ? box.min.x + box.max.x : 0;
    sides[x < 0 ? 0 : 1].push(part);
  }
  const result: THREE.Mesh[] = [];
  for (const parts of sides) {
    if (!parts.length) continue;
    parts.sort((a,b) => (a.boundingBox?.min.z ?? 0)+(a.boundingBox?.max.z ?? 0)
      -(b.boundingBox?.min.z ?? 0)-(b.boundingBox?.max.z ?? 0));
    const counts = parts.map(g => g.index?.count ?? g.getAttribute('position').count);
    const mesh = batch(scene, result.length ? name+'_1' : name, parts);
    trimScenery(mesh, counts, name==='roadside-shrubs' ? .14 : 0);
    result.push(mesh);
  }
  return result;
}

/** Latar statis berlapis dan rumpun yang bergoyang bersama, tanpa collider. */
export function buildMapHorizon(scene: THREE.Scene, zone: keyof typeof HORIZONS) {
  const { z, mouth, end, half } = HORIZONS[zone];
  const land: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const shade: THREE.BufferGeometry[] = [];
  const kos = zone === 'kos';
  const market = zone === 'market';
  const garden = zone === 'garden';
  const depth = end - mouth;
  const height = zone === 'garden' ? 3.6 : 4.6;
  function block(x: number, y: number, dz: number, w: number, h: number, d: number, color: number, tilt = 0) {
    land.push(tint(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z + dz), color));
  }
  function hill(x: number, cz: number, w: number, h: number, d: number, color: number) {
    if (market || kos) {
      // Only the upper hemisphere can be seen. Shade the ridge without another material.
      const near = w <= 10;
      // Distant kos ridges only need three rings above the ground.
      const segments = kos ? (near ? 12 : 8) : (near ? 24 : 16);
      const rings = kos ? 3 : (near ? 6 : 4);
      const dome = tint(new THREE.SphereGeometry(1, segments, rings,
        0, Math.PI*2, 0, Math.PI/2), color);
      const { position, color: rgb } = dome.attributes;
      for (let i = 0; i < position.count; i++) {
        const t = position.getY(i);
        rgb.setXYZ(i, rgb.getX(i)*(0.58+0.8*t), rgb.getY(i)*(0.76+0.55*t), rgb.getZ(i)*(1.1-0.18*t));
      }
      land.push(dome.scale(w, h, d).translate(x, -0.7, cz));
      if (market && w === 10) {
        for (let i = 0; i < 13; i++) {
          const angle = -1.12+i*0.18;
          const radius = 0.68+0.08*Math.sin(2*i);
          const y = h*Math.sqrt(1-radius*radius)-0.96;
          foliage(land, x-Math.sign(x)*w*radius*Math.cos(angle), y, cz+d*radius*Math.sin(angle),
            1.38, 0.92+0.28*Math.cos(i*2.3), 1.26, [0x6da35d, 0x54875b, 0x85af60][i%3]);
        }
      }
      return;
    }
    // Leave the tunnel cap intact and keep the distant ridges behind the tree line.
    const byLake = x > 0 && w === 10 && cz < z;
    const east = w === 14 && x > 0 && cz <= 10;
    const north = w === 13 && cz < 0;
    const geo = tint(new THREE.SphereGeometry(1, 12, 5), byLake ? 0x719977 : color);
    const { position, color: rgb } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = position.getY(i);
      const slope = 1 + .14 * Math.sin(position.getZ(i)*4 + x) + .13 * position.getX(i);
      position.setY(i, t * slope);
      rgb.setXYZ(i, rgb.getX(i)*(.78+.43*t), rgb.getY(i)*(.85+.31*t), rgb.getZ(i)*(1.17+.21*t));
    }
    geo.scale(w, h * (byLake ? .62 : east || north ? .75 : 1), d)
      .translate(x + (byLake ? 15 : east ? 7 : 0), -.7, cz - (north ? 7 : 0));
    geo.computeVertexNormals();
    land.push(discardBuried(geo));
  }

  for (const side of [-1, 1]) {
    const front = side * mouth;
    const center = side * (mouth + depth / 2);
    // Talud, balok batu dan lis bata hangat di bawah jalur hijau.
    block(center, height + 0.65, 0, depth + 0.2, 1.3, half * 2 + 4, 0x837967);
    block(front, height + 0.25, 0, 0.55, 0.54, half * 2 + 3.6, 0xd6b580);
    block(front, height + 1.23, 0, 0.7, 0.22, half * 2 + 4.1, 0xb4744c);
    block(side * end, height / 2, 0, 0.15, height, half * 2, 0x302d30);
    // Punggung bukit dan sulur menutupi garis lurus atap.
    hill(side * (end + 5), z, 5.2, height + 4.5, half + 6, 0x749951);
    for (let j = -Math.floor(half + 1); j <= half + 1; j++) {
      const drop = 0.48 + 0.27 * Math.cos(j * 1.8 + side);
      if (market) {
        const top = height + 1.48;
        foliage(land, front + side, top, z+j, 1.75, drop+0.46, 1.22, j%2 ? 0x86b864 : 0x6dad63);
        for (let k = 0; k < 3; k++) {
          const r = 0.32 - k*0.061;
          foliage(land, front-side*0.52, top-k*drop*0.58, z+j+0.11*k,
            r, r+0.04, r, k%2 ? 0x92be5c : 0xabce6c);
        }
        continue;
      }
      land.push(tint(new THREE.SphereGeometry(1, 8, kos ? 4 : 5).scale(1.8, drop + 0.4, 1.25)
        .translate(front + side, height + 1.58, z + j), j % 2 ? 0x669549 : 0x547f42));
      for (let k = 0; k < 3; k++) {
        land.push(tint(new THREE.SphereGeometry(1, kos ? 5 : 6, kos ? 3 : 4).scale(0.25, drop * 0.55, 0.28)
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
        // Keep the hedge on the far bank instead of in the water.
        const edgeX = garden && side > 0 && flank < 0 ? 32.6 : mouth - 1.8;
        const x = side * (edgeX + Math.sin(j * 3.3));
        const cz = z + flank * (half + 1.65 + j * 1.4);
        const h = 1.1 + 0.65 * Math.cos(j * 2.5 + side);
        if (market) {
          // Keep the entire swaying hedge behind the wooden rail (x = ±22.4).
          const back = side * (24.05 + Math.sin(j*3.3)*0.26);
          const frontRow = side * (23.23 + 0.09*Math.cos(j));
          foliage(leaves, back, -0.04, cz, 1.08, 0.65+h*0.55, 1.13,
            j%2 ? 0x73aa61 : 0x8fbf63, true);
          if (j >= 5) continue;
          foliage(leaves, frontRow, -0.04, cz+flank*0.39, 0.51, 0.42+h*0.23, 0.78,
            j%2 ? 0xa5ca62 : 0x83b652, true);
          if (j < 4) {
            foliage(leaves, side*22.95, -0.02, cz-0.24*flank, 0.32, 0.37, 0.49, 0xb6d971, true);
            for (let k = -1; k <= 1; k++) {
              const bud = new THREE.SphereGeometry(0.061, 6, 3);
              leaves.push(tint(bud.translate(side*22.77, 0.31-0.055*k*k, cz+flank*(k*0.17-0.24)),
                k === 0 ? 0xffba57 : 0xffefbc));
            }
          }
          continue;
        }
        const shrub = kos
          ? new THREE.SphereGeometry(1, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2)
          : new THREE.SphereGeometry(1, 7, 4);
        leaves.push(tint(shrub.scale(1.2, h, 1.1)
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
  // Keep the two tunnel approaches at opposite ends of the same buffer.
  if (market) {
    for (const part of land) part.computeBoundingBox();
    land.sort((a,b) => a.boundingBox!.min.x + a.boundingBox!.max.x - b.boundingBox!.min.x - b.boundingBox!.max.x);
  }
  if (garden) gardenSectors(scene, 'village-hills', land);
  else {
    const hills = batch(scene, 'village-hills', land);
    // Paired hills can span the whole screen. Limit the finer market pass
    // to 192 extra boxes per changed view, even if more scenery is added.
    const runSize = market ? (land.length <= 384 ? 1 : 2) : 6;
    if (market || kos) trimScenery(hills, land.map(g => g.index!.count), 0, runSize, market);
  }
  const lanterns = new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: 0xffdf93 }));
  for (const lamp of lamps) lamp.dispose();
  lanterns.name = 'village-portal-lights';
  lanterns.userData.noOcclusion = true;
  scene.add(lanterns);
  const shrubs = garden ? gardenSectors(scene, 'roadside-shrubs', leaves) : [batch(scene, 'roadside-shrubs', leaves)];
  for (const mesh of shrubs) {
    mesh.matrixAutoUpdate = false;
    const before = mesh.onBeforeRender;
    mesh.onBeforeRender = function(renderer,scene,camera,geometry,material,group) {
      mesh.matrix.elements[4] = Math.sin(performance.now() * 0.0016) * 0.055;
      mesh.matrixWorldNeedsUpdate = true;
      before.call(this,renderer,scene,camera,geometry,material,group);
    };
    if (market || kos) trimScenery(mesh, leaves.map(g => g.index!.count), 0.14, market ? 2 : 6, market);
  }
  const shadow = new THREE.Mesh(mergeGeometries(shade), new THREE.MeshBasicMaterial({
    color: 0x252631, transparent: true, opacity: 0.235, depthWrite: false,
  }));
  for (const plane of shade) plane.dispose();
  shadow.name = 'tunnel-shade';
  shadow.userData.noOcclusion = true;
  scene.add(shadow);
}
