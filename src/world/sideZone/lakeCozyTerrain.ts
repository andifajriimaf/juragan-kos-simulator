import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  westShoreX, southShoreZ, northShoreZ, eastShoreX, DOCK_SHORE_GAP, lakePlantBaseY,
} from './lakeShoreLayout.ts';

type Weather = 'sunny' | 'rain' | 'snow';
type Point = readonly [number, number];
type Batch = { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; summer: Float32Array; winter: Float32Array };

const rand = (i: number): number => {
  const n = Math.sin(i * 127.1 + 17.57) * 43758.5453;
  return n - Math.floor(n);
};

/** Meshes are baked once, with no per-frame geometry generation or extra lights. */
class PaletteBatch {
  private readonly pieces: THREE.BufferGeometry[] = [];
  private readonly snowColors: Float32Array[] = [];

  add(geometry: THREE.BufferGeometry, color: number, x=0, y=0, z=0,
    sx=1, sy=1, sz=1, yaw=0, snow=0.6): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    g.scale(sx, sy, sz).rotateY(yaw).translate(x, y, z);
    const base = new THREE.Color(color);
    const frozen = base.clone().lerp(new THREE.Color(0xeaf2f4), snow);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const winter = new Float32Array(count * 3);
    for (let i=0; i<count; i++) {
      base.toArray(colors, i * 3);
      frozen.toArray(winter, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(g);
    this.snowColors.push(winter);
  }

  box(c: number,x: number,y: number,z: number,w: number,h: number,d: number): void {
    this.add(new THREE.BoxGeometry(1,1,1), c,x,y,z,w,h,d);
  }

  round(c: number,x: number,y: number,z: number,w: number,h: number,d: number,
    detail=0, yaw=0, snow=0.4): void {
    this.add(new THREE.IcosahedronGeometry(1,detail), c,x,y,z,w,h,d,yaw,snow);
  }

  ribbon(outer: readonly Point[], inner: readonly Point[], yo: number, yi: number, color: number): void {
    const vertices: number[] = [];
    for (let i=0; i<outer.length-1; i++) {
      const p=outer[i], q=outer[i+1], r=inner[i], s=inner[i+1];
      // Choose winding with the upper face normal pointing towards sky.
      const up = (r[1]-p[1])*(q[0]-p[0]) - (r[0]-p[0])*(q[1]-p[1]);
      if (up >= 0) vertices.push(p[0],yo,p[1],r[0],yi,r[1],q[0],yo,q[1],q[0],yo,q[1],r[0],yi,r[1],s[0],yi,s[1]);
      else vertices.push(p[0],yo,p[1],q[0],yo,q[1],r[0],yi,r[1],q[0],yo,q[1],s[0],yi,s[1],r[0],yi,r[1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    this.add(g,color);
  }

  finish(name: string, shadows: boolean): Batch {
    const geometry = mergeGeometries(this.pieces);
    if (!geometry) throw new Error('Could not merge lake scenery');
    const attr = geometry.getAttribute('color');
    const summer = new Float32Array(attr.array);
    const winter = new Float32Array(summer.length);
    let off=0;
    for (const p of this.snowColors) { winter.set(p,off); off+=p.length; }
    for (const p of this.pieces) p.dispose();
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.95}));
    mesh.name=name;
    mesh.receiveShadow=shadows;
    return {mesh,summer,winter};
  }
}

function sample(from: number,to: number,step: number,fn: (v:number)=>Point): Point[] {
  const n=Math.ceil((to-from)/step);
  return Array.from({length:n+1},(_,i)=>fn(from+(to-from)*i/n));
}

function bank(batch: PaletteBatch,points: readonly Point[],dx: number,dz: number,far=false): void {
  const shift=(offset:number): Point[] => points.map(([x,z])=>[x+dx*offset,z+dz*offset]);
  batch.ribbon(shift(far?-3.5:-1),shift(-0.38),0.13,far?0.52:0.22,far?0x74995d:0x83a75c);
  batch.ribbon(shift(-0.38),points,far?0.52:0.22,0.15,0xc4a777);
  batch.ribbon(points,shift(0.23),0.15,0.105,0xd8c69c);
}

function tree(batch: PaletteBatch,x: number,z: number,size: number,index: number): void {
  const palette=[0x759f57,0x89b768,0x548a58,0xa2b96c];
  const y=0.13;
  batch.add(new THREE.CylinderGeometry(0.12*size,0.2*size,1.5*size,5),0x826044,x,y+size*0.66,z,1,1,1,0,0.12);
  // Distant trees use 20-triangle crowns instead of the detailed near trees.
  batch.round(palette[index%4],x,y+size*1.7,z,size*0.82,size*0.9,size*0.79,0,index*0.9,0.42);
  batch.round(palette[(index+1)%4],x-size*0.34,y+size*1.85,z+0.1,size*0.59,size*0.69,size*0.57,0,index*0.5,0.42);
}

/** Continuous shoreline and far scenery (outside the walkable area), plus
 * seasonal flower clusters. All meshes are scoped to the existing lake zone. */
export class LakeCozyTerrain {
  readonly group = new THREE.Group();
  private readonly batches: readonly Batch[];
  private readonly flowers: Batch;
  private weather: Weather | null = null;

  constructor() {
    this.group.name='lake_cozy_terrain';
    const near=new PaletteBatch();
    bank(near,sample(-31,DOCK_SHORE_GAP[0],0.75,z=>[westShoreX(z),z]),1,0);
    bank(near,sample(DOCK_SHORE_GAP[1],3.1,0.75,z=>[westShoreX(z),z]),1,0);
    bank(near,sample(5.75,31.6,0.75,x=>[x,southShoreZ(x)]),0,-1);

    const far=new PaletteBatch();
    bank(far,sample(5,33,0.9,x=>[x,northShoreZ(x)]),0,1,true);
    bank(far,sample(-31.5,3.1,0.9,z=>[eastShoreX(z),z]),-1,0,true);
    // Fill the corners and horizon beyond the original 76×62 grass plane.
    far.box(0x87a96b,22,-0.14,-36.9,45,0.39,10.1);
    far.box(0x729652,-6.1,-0.23,-28.6,22.6,0.35,24.2);
    far.box(0x87a96b,37,-0.14,-14.3,10,0.39,45);
    for(let i=0;i<8;i++) {
      far.round(i%2?0x84ad77:0x759f70,5+i*4.8,-0.65,-38.7,6.1,2+rand(i)*1.5,5.2,1);
      far.round(i%2?0x7da573:0x91b188,38.8,-0.7,1-i*4.8,5.3,1.9+rand(i+34)*1.4,5.6,1);
    }
    for(let i=0;i<19;i++) {
      tree(far,6+i*1.49+(rand(i+93)-0.5)*0.7,-31.1-rand(i+44)*2.8,0.68+rand(i+21)*0.62,i);
      tree(far,31+rand(i+65)*2.6,-29.1+i*1.68+(rand(i+73)-0.5)*0.65,0.65+rand(i+13)*0.68,i+7);
    }
    const flowers=new PaletteBatch();
    const flower=(x:number,z:number,i:number) => {
      const y=lakePlantBaseY(x,z);
      flowers.box(0x739248,x,y+0.09,z,0.035,0.18,0.035);
      flowers.round([0xffecb3,0xe69b9b,0xf0d3ab][i%3],x,y+0.19,z,0.09,0.048,0.09);
    };
    for(let i=0;i<19;i++){const z=-4.6-i*1.1; flower(westShoreX(z)-0.16,z,i);}
    for(let i=0;i<16;i++){const x=6.5+i*1.36;flower(x,southShoreZ(x)+0.18,i);}
    for(const [x,z] of [[8.8,-6],[9.4,-6.4],[7.4,1.35],[8.7,1.2],[11.6,-8.5],[11,-10.3]] as const) {
      flowers.add(new THREE.CylinderGeometry(0.24,0.23,0.033,8),0x548f57,x,0.119,z);
      for(let p=0;p<5;p++){const a=p*Math.PI*2/5;flowers.round(0xf4b9b2,x+0.064*Math.cos(a),0.19,z+0.064*Math.sin(a),0.066,0.055,0.066);}
      flowers.round(0xffdda1,x,0.225,z,0.048,0.04,0.048);
    }
    this.flowers=flowers.finish('lake_cozy_flowers',false);
    this.batches=[near.finish('lake_cozy_shore',true),far.finish('lake_cozy_horizon',false)];
    for(const b of this.batches) this.group.add(b.mesh);
    this.group.add(this.flowers.mesh);
  }

  syncWeather(weather: Weather): void {
    if(this.weather===weather) return;
    const wasFrozen=this.weather==='snow', frozen=weather==='snow';
    this.weather=weather;
    for(const batch of this.batches) {
      if(wasFrozen!==frozen) {
        const attr=batch.mesh.geometry.getAttribute('color');
        (attr.array as Float32Array).set(frozen?batch.winter:batch.summer);
        attr.needsUpdate=true;
      }
      batch.mesh.material.color.setHex(weather==='rain'?0xb7c2ba:0xffffff);
    }
    this.flowers.mesh.visible=!frozen;
    this.flowers.mesh.material.color.setHex(weather==='rain'?0xb7c2ba:0xffffff);
  }
}
