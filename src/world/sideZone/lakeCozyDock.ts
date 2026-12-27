import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCanvasTexture } from '../kosUtils.ts';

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

export function buildLakeFishingSign(): THREE.Group {
  const group=new THREE.Group();
  group.name='lake_fishing_sign';
  const timber=new THREE.MeshStandardMaterial({color:0x715138,roughness:0.9});
  const post=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.36,0.1),timber);
  post.position.y=0.68;
  const board=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.43,1.06),timber);
  board.position.y=1.13;
  group.add(post,board);
  const tex=makeCanvasTexture(256,104,(c,w,h)=>{
    c.fillStyle='#d9b98b';c.fillRect(0,0,w,h);
    c.strokeStyle='#8f653d';c.lineWidth=7;c.strokeRect(7,7,w-14,h-14);
    c.fillStyle='#513b2c';c.textAlign='center';
    c.font='bold 26px sans-serif';c.fillText('DANAU RT 04',w/2,45);
    c.font='20px sans-serif';c.fillText('TEMPAT MANCING',w/2,76);
  });
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(1.04,0.41),new THREE.MeshStandardMaterial({map:tex,roughness:1}));
  plate.rotation.y=-Math.PI/2;
  plate.position.set(-0.071,1.13,0);
  group.add(plate);
  // Within the existing solid water collider, not in the dock/ramp corridor.
  group.position.set(5.48,0,-3.78);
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
