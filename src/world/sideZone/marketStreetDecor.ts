import * as THREE from 'three';
import { trimScenery } from './marketScenery.ts';
import { Kit } from './gardenKit.ts';
import { prepareMarketOccluder } from './marketOcclusion.ts';
import type { AABB } from '../KosWorld';
import type { ZoneWalkBounds } from './leftLotScene';
import { MARKET_GANG_CENTER_X, MARKET_GANG_WIDTH, MARKET_PATIO_CENTER_Z, MARKET_PATIO_DEPTH } from './marketGround.ts';

const wood = 0xa76038, oak = 0xd79353, brass = 0xf4ba58, trim = 0x58362a, jade = 0x30756a;
// Shared anchors for the poles, cables and colliders. Keep the crossing clear.
export const streetXs = [-9.1, 1.95, 9.1];
export const sidewalks = [7.65, 14.85];
const cableHeight = (t: number) => 4.58 - 0.54 * Math.sin(t * Math.PI);

function timber(group: THREE.Group) {
  return new Kit(group, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
}

export function streetDecor(scene: THREE.Scene, lamp: THREE.MeshStandardMaterial,
  glow: THREE.MeshBasicMaterial, paper: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  group.name = 'marketStreetDecor';
  scene.add(group);
  const frame = timber(group);
  const glass = new Kit(group, lamp);
  const lanterns = new Kit(group, paper);
  const disc = new THREE.CircleGeometry(3.4, 20).rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(disc, glow, 6);
  group.add(pools);
  let pool = 0;
  const vertices: number[] = [], colors: number[] = [];
  const palette = [0xff7754, 0xffce55, 0x46c7ac, 0x79b9ee, 0xf4869e];

  for (const x of streetXs) {
    for (const z of sidewalks) {
      const dir = z === sidewalks[0] ? 1 : -1;
      const lightZ = z + dir * 0.64;
      frame.box(wood, x, 2.34, z, 0.19, 4.68, 0.19);
      frame.box(trim, x, 0.26, z, 0.34, 0.52, 0.34);
      frame.box(oak, x, 0.54, z, 0.38, 0.1, 0.38);
      for (const y of [0.67, 3.7, 4.57]) frame.box(brass, x, y, z, 0.225, 0.08, 0.225);
      frame.box(oak, x, 4.32, z+dir*0.33, 0.17, 0.15, 0.98);
      frame.box(wood, x, 4.05, z+dir*0.22, 0.11, 0.11, 0.62, -dir*Math.PI/4);
      frame.cyl(jade, x, 4.75, z, 0.08, 0.24, 0.16, 4, 0, Math.PI/4);
      frame.ball(brass, x, 4.86, z, 0.075, 0.1, 0.075);
      frame.cyl(trim, x, 4.18, lightZ, 0.04, 0.04, 0.2);
      frame.cyl(jade, x, 4.04, lightZ, 0.09, 0.32, 0.17, 6);
      frame.cyl(brass, x, 3.95, lightZ, 0.32, 0.32, 0.035, 6);
      glass.cyl(0xffffff, x, 3.76, lightZ, 0.205, 0.16, 0.36, 6);
      frame.cyl(trim, x, 3.55, lightZ, 0.2, 0.14, 0.08, 6);
      pools.setMatrixAt(pool++, new THREE.Matrix4().makeTranslation(x, 0.08, z+dir*0.9));
    }
    // The cable nodes also anchor the paper shades and the two corners of each flag.
    for (let i=0; i<16; i++) {
      const z = sidewalks[0]+i*0.45;
      const y = cableHeight(i/16), dy = cableHeight((i+1)/16)-y;
      frame.box(trim, x, y+dy/2, z+0.225, 0.03, 0.03, Math.hypot(0.45, dy), -Math.atan2(dy, 0.45));
      if (i<2 || i>13) continue;
      if (i%2===0) {
        const c = new THREE.Color(palette[(colors.length/9)%palette.length]);
        const left = (y + cableHeight((i-1)/16))/2;
        vertices.push(x, left, z-0.225, x, y+dy/2, z+0.225, x, y-0.4, z);
        for (let j=0;j<3;j++) colors.push(c.r, c.g, c.b);
      } else {
        frame.cyl(trim, x, y-0.06, z, 0.017, 0.017, 0.12, 5);
        frame.cyl(wood, x, y-0.12, z, 0.094, 0.094, 0.05);
        lanterns.add(new THREE.SphereGeometry(0.158, 8, 5).scale(1, 1.12, 1), 0xffffff, x, y-0.29, z);
        frame.cyl(wood, x, y-0.46, z, 0.085, 0.085, 0.05);
        frame.cyl(0xe45334, x, y-0.535, z, 0.022, 0.046, 0.11, 5);
      }
    }
  }
  frame.finish();
  glass.finish();
  lanterns.finish();
  // Each static kit emits the same contiguous run per crossing. Keep the
  // animated flags, light pools and lights independent of the camera.
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh ||
        mesh.castShadow || mesh.geometry.index) continue;
    const size = mesh.geometry.attributes.position.count / streetXs.length;
    if (size % 3 === 0) trimScenery(mesh, streetXs.map(() => size), 0.02, 1);
  }
  const cloth = new THREE.BufferGeometry();
  const pos = new THREE.Float32BufferAttribute(vertices, 3).setUsage(THREE.DynamicDrawUsage);
  cloth.setAttribute('position', pos);
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  group.add(new THREE.Mesh(cloth, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide})));
  for (const mesh of group.children) {
    if (mesh instanceof THREE.Mesh) prepareMarketOccluder(mesh);
  }
  return {
    update(phase:number) {
      for(let i=2;i<pos.count;i+=3) {
        const swing = Math.sin(phase*2.4+i*0.23);
        pos.setX(i, pos.getX(i-1)+0.105*swing);
        pos.setY(i, vertices[i*3+1]+0.014*swing*swing);
      }
      pos.needsUpdate = true;
    },
    dispose() { pools.dispose(); },
  };
}

export function eastFence(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.position.x = 22.4;
  scene.add(group);
  const kit = timber(group);
  for(const [a, b] of [[4.6, 7.8], [14.7, 17.6]]) {
    for(const z of [a, b]) {
      kit.box(wood, 0, 0.55, z, 0.23, 1.1, 0.23);
      kit.box(trim, 0, 0.15, z, 0.27, 0.3, 0.27);
      kit.box(brass, 0, 0.98, z, 0.25, 0.08, 0.25);
      kit.cyl(jade, 0, 1.16, z, 0.06, 0.25, 0.14, 4, 0, Math.PI/4);
    }
    for(const y of [0.32, 0.84]) kit.box(oak, 0, y, (a+b)/2, 0.14, 0.16, b-a);
    for(const sign of [-1, 1]) {
      kit.box(wood, 0, 0.58, (a+b)/2+sign*(b-a)/4, 0.1, 0.12, Math.hypot((b-a)/2, 0.52), sign*Math.atan2(0.52, (b-a)/2));
      kit.box(brass, 0, 0.84, (a+b)/2+sign*0.44, 0.15, 0.165, 0.18);
    }
  }
  kit.finish();
}

// Close the back of the patio up to the existing alley walls, leaving the gravel path clear.
export function patioFence(scene: THREE.Scene, colliders: AABB[], bounds: ZoneWalkBounds) {
  const group = new THREE.Group();
  group.name = 'marketPatioFence';
  const kit = timber(group);
  const z = MARKET_PATIO_CENTER_Z - MARKET_PATIO_DEPTH / 2;
  const halfPost = 0.1;
  const halfPath = MARKET_GANG_WIDTH / 2;
  const maxSpan = 2.4;
  for (const [start, end] of [
    [bounds.minX, MARKET_GANG_CENTER_X - halfPath - halfPost],
    [MARKET_GANG_CENTER_X + halfPath + halfPost, bounds.maxX],
  ]) {
    const width = end - start;
    const spans = Math.ceil(width / maxSpan);
    for (let i = 0; i <= spans; i++) {
      const x = start + width * i / spans;
      kit.box(wood, x, 0.52, z, halfPost * 2, 1.04, halfPost * 2);
      kit.box(jade, x, 1.05, z, 0.23, 0.08, 0.23);
    }
    for (const y of [0.36, 0.8]) kit.box(oak, (start + end) / 2, y, z, width, 0.16, 0.1);
    colliders.push({ minX: start - halfPost, maxX: end + halfPost,
      minZ: z - halfPost, maxZ: z + halfPost, floor: 1 });
  }
  kit.finish();
  scene.add(group);
}
