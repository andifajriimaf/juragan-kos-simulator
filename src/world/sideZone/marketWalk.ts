import * as THREE from 'three';
import { trimScenery } from './marketScenery.ts';
import { prepareMarketOccluder } from './marketOcclusion.ts';
import { Kit } from './gardenKit.ts';
import { MARKET_GANG_TOP_Y, MARKET_SIDEWALK_WIDTH } from './marketGround.ts';
import type { GangAlleyDressingOptions } from '../gangAlleyDressing.ts';

// One four-metre repeat shared by the two pavements. Bake the trim and bevels once.
export function marketPaving() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ac8971';
  ctx.fillRect(0, 0, 512, 512);
  function tile(x: number, y: number, w: number, h: number, color: string) {
    const bevel = ctx.createLinearGradient(0, y, 0, y+h);
    bevel.addColorStop(0, '#fff0ce');
    bevel.addColorStop(0.08, color);
    bevel.addColorStop(0.9, color);
    bevel.addColorStop(1, '#ae8063');
    ctx.fillStyle = bevel;
    ctx.beginPath();
    ctx.roundRect(x+1, y+1, w-2, h-2, 5);
    ctx.fill();
  }
  const sand = ['#efd6b5', '#e6c8a9', '#e9ceae', '#f1dabc', '#e6c7a3'];
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 6; col++) {
      tile((col + (row%2)*0.5)*512/6, 44+53*row, 512/6, 53, sand[(row*2+col+6)%5]);
    }
  }
  for (const y of [0, 468]) {
    for (let i = 0; i < 16; i++) {
      tile(i*32, y, 32, 44, i%2 ? '#c68059' : '#d59668');
      if (i%4 === 1) {
        ctx.save();
        ctx.translate(i*32+16, y+22);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle = '#ffe1a9';
        ctx.fillRect(-9, -9, 18, 18);
        ctx.fillStyle = '#538975';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = MARKET_SIDEWALK_WIDTH/4;
  map.anisotropy = 4;
  return map;
}

// Local coordinates in the alley group. Flowers sit on the existing shrub positions.
export function dressMarketWalk(group: THREE.Group, layout: GangAlleyDressingOptions) {
  const kit = new Kit(group, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const counts: number[] = [];
  let start = 0;
  const mark = () => {
    counts.push(kit.vertexCount - start);
    start = kit.vertexCount;
  };
  const petals = [0xffad52, 0xff8671, 0xfff0b7];
  for (const side of [-1, 1]) {
    const bushes = side < 0 ? layout.leftShrubs : layout.rightShrubs;
    bushes.forEach(({ dx, z, scale }, index) => {
      const x = side*(dx-0.12);
      for (let i = -2; i <= 2; i++) {
        const height = (0.48 - 0.042*i*i)*scale;
        const dz = z+i*0.16*scale;
        kit.add(new THREE.SphereGeometry(1, 8, 5).scale(0.14, 0.19, 0.16),
          i%2 ? 0x90bc51 : 0x69a449, x, height-0.19, dz);
        if (Math.abs(i) === 2) continue;
        const color = petals[(index+i+3)%3];
        for (let p = 0; p < 5; p++) {
          const angle = p*2*Math.PI/5;
          const rise = 0.047*Math.cos(angle);
          kit.ball(color, x+side*rise, height+rise, dz+0.065*Math.sin(angle), 0.046, 0.043, 0.047);
        }
        kit.ball(0xffcf55, x-side*0.025, height+0.025, dz, 0.039, 0.039, 0.039);
      }
      mark();
    });
  }
  for (let i = 0; i < 14; i++) {
    const stone = new THREE.CylinderGeometry(0.36, 0.38, 0.022, 9).scale(1.32, 1, 0.74);
    kit.add(stone, [0xd8be99, 0xc7ad8d, 0xe4ccaa][i%3],
      i%2 ? 0.13 : -0.13, MARKET_GANG_TOP_Y, 3.52-i*0.64, 0, Math.sin(i*3.7)*0.15);
    mark();
  }
  for (const z of [2.6, -2.6]) {
    const x = -1.32;
    kit.box(0x693f2c, x, 0.25, z, 0.19, 0.5, 0.19);
    for (const y of [0.5, 2.19]) kit.box(0xe4ac54, x, y, z, 0.21, 0.06, 0.21);
    kit.box(0x613929, x, 2.2, z, 0.31, 0.05, 0.31);
    kit.box(0xe4ac54, x, 2.49, z, 0.4, 0.035, 0.4);
    kit.cyl(0x39766a, x, 2.58, z, 0.064, 0.31, 0.16, 4, 0, Math.PI/4);
    kit.ball(0xffbd56, x, 2.69, z, 0.055, 0.07, 0.055);
    mark();
  }
  const mesh = kit.finish();
  if (!mesh) return;
  const geometry = mesh.geometry;
  const size = geometry.attributes.position.count;
  // One run per flower bed, paving stone and lamp. Keep the full draw if
  // future kits exceed the per-view limit or need a wider index.
  if (size !== start || size > 65535 || counts.length > 32 || geometry.index) return;
  const ids = new Uint16Array(size);
  for (let i = 0; i < size; i++) ids[i] = i;
  geometry.setIndex(new THREE.BufferAttribute(ids, 1));
  trimScenery(mesh, counts, 0, 1, true);
  prepareMarketOccluder(mesh);
}
