import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCanvasTexture } from '../kosUtils.ts';
import { Kit } from './gardenKit.ts';

/** Two draw calls per rustic lantern. The existing zone lighting drives the
 * bulb material; no new PointLight or shadow caster is added. */
export function buildLakeLantern(bulb: THREE.MeshStandardMaterial): THREE.Group {
  const group=new THREE.Group();
  const pieces: THREE.BufferGeometry[]=[];
  const color=new THREE.Color();
  const add=(geometry:THREE.BufferGeometry,hex:number,x:number,y:number,z:number):void=>{
    const g=geometry.index?geometry.toNonIndexed():geometry;
    if(g!==geometry)geometry.dispose();
    g.deleteAttribute('uv');
    g.translate(x,y,z);
    color.setHex(hex);
    const count=g.getAttribute('position').count;
    const colors=new Float32Array(count*3);
    for(let i=0;i<count;i++)color.toArray(colors,i*3);
    g.setAttribute('color',new THREE.BufferAttribute(colors,3));
    pieces.push(g);
  };
  const box=(hex:number,x:number,y:number,z:number,w:number,h:number,d:number):void=>{
    add(new THREE.BoxGeometry(w,h,d),hex,x,y,z);
  };
  box(0x705539,0,0.57,0,0.14,1.14,0.14);
  box(0x997b54,0,0.055,0,0.28,0.11,0.28);
  box(0x6b513d,0,1.18,0,0.26,0.075,0.26);
  for(const dx of [-0.115,0.115])for(const dz of [-0.115,0.115])box(0x73523a,dx,1.36,dz,0.04,0.34,0.04);
  add(new THREE.ConeGeometry(0.22,0.17,4).rotateY(Math.PI/4),0xa86a49,0,1.57,0);
  const geo=mergeGeometries(pieces);
  if(!geo)throw new Error('Lake lantern geometry');
  for(const p of pieces)p.dispose();
  group.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.88})));
  const glass=new THREE.Mesh(new THREE.BoxGeometry(0.20,0.3,0.20),bulb);
  glass.position.y=1.36;
  group.add(glass);
  return group;
}

export type LakeLanternPlacement = readonly [x: number, y: number, z: number, scale?: number];

/** All waterfront lamps share one geometry/material batch for wood and glass.
 * The bulb material remains shared with the evening controller. */
export function buildLakeLanternBatch(
  bulb: THREE.MeshStandardMaterial, placements: readonly LakeLanternPlacement[],
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lake_lantern_batch';
  if (placements.length === 0) return group;
  const template = buildLakeLantern(bulb);
  for (const child of template.children) {
    if (!(child instanceof THREE.Mesh)) continue;
    const batch = new THREE.InstancedMesh(child.geometry, child.material, placements.length);
    batch.name = child.material === bulb ? 'lake_lantern_glass' : 'lake_lantern_frames';
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < placements.length; i++) {
      const [x, y, z, scale = 1] = placements[i];
      matrix.makeScale(scale, scale, scale).setPosition(
        x + child.position.x * scale, y + child.position.y * scale, z + child.position.z * scale,
      );
      batch.setMatrixAt(i, matrix);
    }
    batch.computeBoundingSphere();
    group.add(batch);
  }
  return group;
}

/** Hand-painted waterside sign, with one small texture shared by both faces. */
function createLakeFishingSignTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(320, 144, (c,w,h) => {
    const paper = c.createLinearGradient(0,0,0,h);
    paper.addColorStop(0,'#f5e5be'); paper.addColorStop(1,'#e2c99b');
    c.fillStyle=paper; c.fillRect(0,0,w,h);
    c.strokeStyle='#9b7146'; c.lineWidth=5; c.strokeRect(6,6,w-12,h-12);
    c.strokeStyle='rgba(155,113,70,.17)'; c.lineWidth=1.5;
    for(let i=0;i<5;i++) {
      c.beginPath(); c.moveTo(12,22+i*25);
      c.bezierCurveTo(w*.3,18+i*25,w*.68,27+i*25,w-12,22+i*25); c.stroke();
    }
    c.fillStyle='#254c43'; c.textAlign='center'; c.font='bold 36px sans-serif';
    c.fillText('DANAU RT 04',w/2,53,w-30);
    c.font='bold 22px sans-serif'; c.fillText('MANCING  •  SANTAI',w/2,87,w-32);
    // Hand-painted fish and two little waves.
    c.fillStyle='#587c6b'; c.beginPath(); c.ellipse(w/2,111,17,7,0,0,Math.PI*2); c.fill();
    c.beginPath(); c.moveTo(w/2-15,111); c.lineTo(w/2-25,104); c.lineTo(w/2-25,118); c.closePath(); c.fill();
    c.fillStyle='#f5e5be'; c.beginPath(); c.arc(w/2+10,109,1.8,0,Math.PI*2); c.fill();
    c.strokeStyle='#587c6b'; c.lineWidth=2.5;
    for(const x of [w/2-68,w/2+33]) {
      c.beginPath(); c.moveTo(x,112); c.quadraticCurveTo(x+9,106,x+18,112);
      c.quadraticCurveTo(x+27,118,x+36,112); c.stroke();
    }
  });
}

/** Two draw calls: timber/frame batch and a reversible, readable sign panel.
 * No collider is required: the existing solid water boundary covers it. */
export function buildLakeFishingSign(texture: THREE.Texture = createLakeFishingSignTexture()): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lake_fishing_sign';
  group.position.set(5.48,0,-3.85);
  const trim = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9});
  const kit = new Kit(group,trim);
  for (const z of [-.43,.43]) {
    kit.box(0x755639,0,.62,z,.10,1.24,.10);
    kit.box(0xa78557,0,1.26,z,.14,.065,.14);
  }
  kit.add(lakeDeckBoard(.13,.51,1.08),0x986e46,0,1.18,0);
  for (const y of [.925,1.435]) kit.box(0x755639,0,y,0,.17,.055,1.12);
  kit.finish();
  const front = new THREE.PlaneGeometry(1.02,.45).rotateY(-Math.PI/2).translate(-.068,1.18,0);
  const back = new THREE.PlaneGeometry(1.02,.45).rotateY(Math.PI/2).translate(.068,1.18,0);
  const panels = mergeGeometries([front,back]);
  front.dispose(); back.dispose();
  if (!panels) throw new Error('Invalid lake sign geometry');
  const plate = new THREE.Mesh(panels,new THREE.MeshStandardMaterial({map:texture,roughness:.89}));
  plate.name = 'lake_sign_two_faces';
  group.add(plate);
  return group;
}

/** Chamfer the walking edges with 28 triangles, not a high-segment rounded box. */
export function lakeDeckBoard(width: number, height: number, depth: number): THREE.BufferGeometry {
  const d = depth / 2, h = height / 2, bevel = Math.min(0.018, h * 0.35, d * 0.35);
  const profile = new THREE.Shape();
  profile.moveTo(-d + bevel, -h);
  profile.lineTo(d - bevel, -h);
  profile.lineTo(d, -h + bevel);
  profile.lineTo(d, h - bevel);
  profile.lineTo(d - bevel, h);
  profile.lineTo(-d + bevel, h);
  profile.lineTo(-d, h - bevel);
  profile.lineTo(-d, -h + bevel);
  profile.closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false, steps: 1 });
  geometry.rotateY(Math.PI / 2).translate(-width / 2, 0, 0);
  const pos = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const u = Math.abs(normal.getX(i)) > 0.5 ? pos.getZ(i) / depth + 0.5 : pos.getX(i) / width + 0.5;
    const v = Math.abs(normal.getY(i)) > 0.5 ? pos.getZ(i) / depth + 0.5 : pos.getY(i) / height + 0.5;
    uv.setXY(i, u, v);
  }
  return geometry;
}
