import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trimScenery } from './marketScenery.ts';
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
    const frozen = new THREE.Color();
    const snowTint = new THREE.Color(0xeaf2f4);
    const existingColors = g.getAttribute('color');
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const winter = new Float32Array(count * 3);
    for (let i=0; i<count; i++) {
      if (existingColors) base.setRGB(existingColors.getX(i), existingColors.getY(i), existingColors.getZ(i));
      base.toArray(colors, i * 3);
      frozen.copy(base).lerp(snowTint, snow).toArray(winter, i * 3);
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

  ribbon(outer: readonly Point[], inner: readonly Point[], yo: number, yi: number,
    outerColor: number, innerColor: number): void {
    const vertices: number[] = [];
    const colors: number[] = [];
    const edgeColors = [new THREE.Color(outerColor), new THREE.Color(innerColor)];
    const tint = new THREE.Color();
    const vertex = ([x,z]: Point, y: number, edge: number): void => {
      vertices.push(x,y,z);
      // Shared world-space tint keeps the ribbon joins invisible.
      const variation = 1 + 0.055 * Math.sin(x*1.8+z*0.9) + 0.035 * Math.cos(z*2.1-x);
      tint.copy(edgeColors[edge]).multiplyScalar(variation);
      colors.push(tint.r,tint.g,tint.b);
    };
    for (let i=0; i<outer.length-1; i++) {
      const p=outer[i], q=outer[i+1], r=inner[i], s=inner[i+1];
      const up = (r[1]-p[1])*(q[0]-p[0]) - (r[0]-p[0])*(q[1]-p[1]);
      vertex(p,yo,0);
      if (up >= 0) {
        vertex(r,yi,1); vertex(q,yo,0);
        vertex(q,yo,0); vertex(r,yi,1); vertex(s,yi,1);
      } else {
        vertex(q,yo,0); vertex(r,yi,1);
        vertex(q,yo,0); vertex(s,yi,1); vertex(r,yi,1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    this.add(g,outerColor);
  }

  finish(name: string, shadows: boolean, material: THREE.MeshStandardMaterial): Batch {
    const counts = this.pieces.map(g=>g.getAttribute('position').count);
    const geometry = mergeGeometries(this.pieces);
    if (!geometry) throw new Error('Could not merge lake scenery');
    const attr = geometry.getAttribute('color');
    const summer = new Float32Array(attr.array);
    const winter = new Float32Array(summer.length);
    let off=0;
    for (const p of this.snowColors) { winter.set(p,off); off+=p.length; }
    for (const p of this.pieces) p.dispose();
    const mesh = new THREE.Mesh(geometry,material);
    mesh.name=name;
    mesh.receiveShadow=shadows;
    if (counts.length > 6) trimScenery(mesh,counts);
    return {mesh,summer,winter};
  }
}

function sample(from: number,to: number,step: number,fn: (v:number)=>Point): Point[] {
  const n=Math.ceil((to-from)/step);
  return Array.from({length:n+1},(_,i)=>fn(from+(to-from)*i/n));
}

function bank(batch: PaletteBatch,points: readonly Point[],dx: number,dz: number,far=false): void {
  const shift=(offset:number): Point[] => points.map(([x,z])=>[x+dx*offset,z+dz*offset]);
  const crest = far ? 0.52 : 0.22;
  batch.ribbon(shift(far?-3.5:-1),shift(-0.38),0.13,crest,0x82a461,0x9baa71);
  batch.ribbon(shift(-0.38),points,crest,0.15,0x9baa71,0xc4aa80);
  batch.ribbon(points,shift(0.23),0.15,0.105,0xc4aa80,0xb2a087);
}

function crown(detail: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1,detail);
  const pos = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
    const bulge=1+0.12*Math.sin(4*x+2*z)*Math.cos(3*y-z);
    pos.setXYZ(i,x*bulge+0.10*y,y*bulge,z*bulge-0.06*y);
    // Smooth silhouette lighting even on the low-detail satellite crowns.
    normal.setXYZ(i,x,y,z);
  }
  return geometry;
}

function tree(batch: PaletteBatch,x: number,z: number,size: number,index: number): void {
  const palette=[0x709b58,0x88ad63,0x56845a,0x9caf68];
  const y=0.13;
  const wide=0.88+rand(index+51)*0.28;
  batch.add(new THREE.CylinderGeometry(0.09*size,0.18*size,1.5*size,5),0x826044,x,y+size*0.66,z,1,1,1,0,0.12);
  batch.add(crown(1),palette[index%4],x,y+size*1.68,z,size*wide,size*0.68,size*0.79,index*0.9,0.42);
  batch.add(crown(0),palette[(index+1)%4],x-size*0.47,y+size*1.52,z+size*0.12,
    size*0.58,size*0.52,size*0.55,index*0.5,0.42);
  batch.add(crown(0),palette[(index+2)%4],x+size*0.50,y+size*1.90,z-size*0.22,
    size*0.48,size*0.49,size*0.53,index*0.7,0.42);
}

/** Continuous low-poly undulating ridges, rather than separately rounded mounds. */
function ridge(batch: PaletteBatch,x: number,z: number,alongX: boolean,seed: number): void {
  const geometry=new THREE.PlaneGeometry(42,10,24,8).rotateX(-Math.PI/2);
  const pos=geometry.getAttribute('position');
  const colors=new Float32Array(pos.count*3);
  const low=new THREE.Color(0x88a66d), high=new THREE.Color(0x6e986d);
  const tint=new THREE.Color();
  for(let i=0;i<pos.count;i++) {
    const u=pos.getX(i), v=pos.getZ(i);
    const taper=Math.max(0,1-Math.pow(v/5,2))*Math.max(0,1-Math.pow(u/21,4));
    const height=taper*(2.3+0.85*Math.sin(u*0.31+seed)+0.48*Math.cos(u*0.69+seed*2));
    pos.setXYZ(i,alongX?x+u:x+v,0.06+height,alongX?z+v:z-u);
    tint.copy(low).lerp(high,Math.min(1,height/3.2)).toArray(colors,i*3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  batch.add(geometry,0x88a66d);
}

/** Continuous shoreline and far scenery (outside the walkable area), plus
 * seasonal flower clusters. All meshes are scoped to the existing lake zone. */
export class LakeCozyTerrain {
  readonly group = new THREE.Group();
  private readonly batches: readonly Batch[];
  private readonly flowers: readonly Batch[];
  private weather: Weather | null = null;

  constructor() {
    this.group.name='lake_cozy_terrain';
    const material = new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.95});
    const build = (name: string, shadows: boolean, fn: (batch: PaletteBatch) => void): Batch => {
      const batch = new PaletteBatch();
      fn(batch);
      const result = batch.finish(name, shadows, material);
      result.mesh.userData.noOcclusion = true;
      return result;
    };
    // Split long banks and north/east scenery at natural boundaries. Every
    // sector keeps identical geometry/tints; frustum culling can skip the rest.
    const near = [
      build('lake_cozy_shore', true, b => bank(b,sample(-31,DOCK_SHORE_GAP[0],0.75,z=>[westShoreX(z),z]),1,0)),
      build('lake_cozy_shore_landing', true, b => bank(b,sample(DOCK_SHORE_GAP[1],3.1,0.75,z=>[westShoreX(z),z]),1,0)),
      build('lake_cozy_shore_south', true, b => bank(b,sample(5.75,31.6,0.75,x=>[x,southShoreZ(x)]),0,-1)),
    ];
    const north = build('lake_cozy_horizon', false, b => {
      bank(b,sample(5,33,0.9,x=>[x,northShoreZ(x)]),0,1,true);
      b.box(0x87a96b,22,-0.14,-36.9,45,0.39,10.1);
      ridge(b,22,-38.7,true,1);
    });
    const east = build('lake_cozy_horizon_east', false, b => {
      bank(b,sample(-31.5,3.1,0.9,z=>[eastShoreX(z),z]),-1,0,true);
      b.box(0x87a96b,37,-0.14,-14.3,10,0.39,45);
      ridge(b,38.8,-15,false,4);
    });
    const corner = build('lake_cozy_horizon_corner', false, b => b.box(0x729652,-6.1,-0.23,-28.6,22.6,0.35,24.2));
    const trees = [
      build('lake_horizon_trees_north', false, b => {
        for (let i=0; i<19; i++)
          tree(b,6+i*1.49+(rand(i+93)-0.5)*0.7,-31.1-rand(i+44)*2.8,0.68+rand(i+21)*0.62,i);
      }),
      build('lake_horizon_trees_east', false, b => {
        for (let i=0; i<19; i++)
          tree(b,31+rand(i+65)*2.6,-29.1+i*1.68+(rand(i+73)-0.5)*0.65,0.65+rand(i+13)*0.68,i+7);
      }),
    ];
    const flower=(b: PaletteBatch,x:number,z:number,i:number) => {
      const y=lakePlantBaseY(x,z);
      b.box(0x739248,x,y+0.09,z,0.035,0.18,0.035);
      b.round([0xffecb3,0xe69b9b,0xf0d3ab][i%3],x,y+0.19,z,0.09,0.048,0.09);
    };
    this.flowers = [
      build('lake_cozy_flowers', false, b => {
        for(let i=0;i<19;i++){const z=-4.6-i*1.1; flower(b,westShoreX(z)-0.16,z,i);}
      }),
      build('lake_cozy_flowers_south', false, b => {
        for(let i=0;i<16;i++){const x=6.5+i*1.36;flower(b,x,southShoreZ(x)+0.18,i);}
      }),
    ];
    this.batches=[...near,north,east,corner,...trees];
    for(const b of [...this.batches,...this.flowers]) this.group.add(b.mesh);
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
    for (const flower of this.flowers) {
      flower.mesh.visible=!frozen;
      flower.mesh.material.color.setHex(weather==='rain'?0xb7c2ba:0xffffff);
    }
  }
}
