import { applyAccessories } from './studioTextiles';
import { surface } from './ownerSurfaces';
import { paintTile } from './ownerPaintTile';
import { FloorZones } from './ownerFloorZones';
import { paintPanel } from './ownerPartitionModel';
import * as THREE from 'three';
import { ownerRoomSize } from '../game/core/ownerRoom.ts';
import { readLook, swatches, type HomeLook } from '../game/core/ownerLife.ts';
import type { OwnerLayout } from './ownerLayout';

const original = new WeakMap<THREE.Material, THREE.Color>();
// Model toko sudah memiliki material privat. Perabot bawaan berbagi kayu dan kain.
const vertexBase = new WeakMap<THREE.BufferGeometry, Float32Array>();
function partIndex(c:THREE.Color) {
  if(Math.max(c.r,c.g,c.b)<.23) return 2;
  if(c.r>c.g*1.32 && c.g>c.b*1.45 && c.b<.42) return 0;
  return 1;
}
export function tintFurniture(root: THREE.Group, tone: number, parts:number[] = [],finish=0) {
  if (!finish && !root.userData.finish && !tone && !root.userData.homeTone && !parts.some(Boolean) && !root.userData.parts?.length) return;
  root.userData.finish=finish;
  root.userData.parts=parts;
  const palette=parts.map(t=>t?new THREE.Color(swatches[t]):null);
  root.userData.homeTone = tone;
  const copies = new Map<THREE.Material, THREE.Material>();
  const apply = (source: THREE.Material) => {
    if (!(source instanceof THREE.MeshStandardMaterial)) return source;
    let mat = source;
    if (!original.has(source) && !root.userData.ownMaterials) {
      const previous = copies.get(source);
      if (previous) return previous;
      mat = source.clone();
      copies.set(source, mat);
      const release = () => {
        source.dispose();
        mat.removeEventListener('dispose', release);
      };
      mat.addEventListener('dispose', release);
    }
    const base = original.get(mat) ?? mat.color.clone();
    original.set(mat, base);
    mat.color.copy(base);
    if (tone) {
      const strength = mat.vertexColors ? 0.95 : 0.72;
      const target = new THREE.Color(swatches[tone]);
      if (!mat.vertexColors) target.multiplyScalar(Math.max(0.16, Math.min(1, (base.r + base.g + base.b) * 0.69)));
      mat.color.lerp(target, strength);
    }
    if(!mat.vertexColors){
      const color=palette[partIndex(base)];
      if(color)mat.color.copy(base).lerp(color,.77);
    }
    surface(mat,finish);
    return mat;
  };
  root.traverse((obj) => {
    if(obj.name==='studio-extra')return;
    if (!(obj instanceof THREE.Mesh)) return;
    const geometry:THREE.BufferGeometry=obj.geometry;
    const attr=geometry.getAttribute('color');
    if(attr && (parts.length || vertexBase.has(geometry))){
      let base=vertexBase.get(geometry);
      if(!base) {
        base=new Float32Array(attr.count*3);
        for(let i=0;i<attr.count;i++)base.set([attr.getX(i),attr.getY(i),attr.getZ(i)],i*3);
        vertexBase.set(geometry,base);
      }
      const rgb=new THREE.Color();
      for(let i=0;i<attr.count;i++){
        rgb.fromArray(base,i*3);
        const target=palette[partIndex(rgb)];
        if(target)rgb.lerp(target,.78);
        attr.setXYZ(i,rgb.r,rgb.g,rgb.b);
      }
      attr.needsUpdate=true;
    }
    obj.material = Array.isArray(obj.material) ? obj.material.map(apply) : apply(obj.material);
  });
}

function pattern(floor: boolean, id: number, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const base = floor
    ? ['', '#d8a46c', '#936142', '#e9e2d1', '#f5e1bd', '#b7ab99','#eee9df','#f5dbb8','#dfce94']
    : ['', '#ffefd7', '#afc5ac', '#d99778', '#a9c9d6', '#f6e7c9', '#e5c998'];
  c.fillStyle = base[id];
  c.fillRect(0, 0, 256, 256);
  if (floor && id <= 2) {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#fff3dc16' : '#35160612';
      c.fillRect(i * 32, 0, 32, 256);
      c.fillStyle = '#63341970';
      c.fillRect(i * 32, 0, 1.5, 256);
      c.fillRect(i * 32, (i % 3) * 84, 32, 2);
      for (let k = 0; k < 6; k++) {
        c.fillStyle = '#3b170917';
        c.fillRect(i * 32 + 4 + k * 4, (k * 29 + i * 53) % 200, 1, 65);
      }
    }
  } else if(floor && id===6){
    for(let i=-3;i<5;i++){
      c.beginPath();c.moveTo(0,i*64);
      c.bezierCurveTo(67,i*64+27,132,i*64+140,256,i*64+128);
      c.lineWidth=i%2?1:3;c.strokeStyle='#98949355';c.stroke();
    }
  } else if(floor && id===8){
    for(let i=0;i<256;i+=4){
      c.fillStyle=i%8?'#b3995660':'#ffebaf';c.fillRect(0,i,256,1);
    }
    c.fillStyle='#677158';c.fillRect(0,0,6,256);c.fillRect(128,0,6,256);
  } else if (floor && id === 5) {
    for(let row=0;row<4;row++) for(let col=-1;col<2;col++) {
      const x=128*col+64*(row%2);
      c.fillStyle=['#ded3c0','#ccc3b6','#ddd6cb','#cbbba7'][(row+col+4)%4];
      c.fillRect(x+1,row*64+1,126,62);
      c.fillStyle='#ffffff47';
      c.fillRect(x+2,row*64+2,124,2);
    }
  } else if (floor || id === 5) {
    for (const x of [64, 192])
      for (const y of [64, 192]) {
        if (floor) {
          c.strokeStyle = '#bfae92';
          c.lineWidth = 3;
          c.strokeRect(x - 64, y - 64, 128, 128);
        }
        if (id === 3) continue;
        if(floor && id===7){
          c.fillStyle='#ac6147';c.save();c.translate(x,y);c.rotate(Math.PI/4);
          c.fillRect(-37,-37,74,74);c.fillStyle='#406660';c.fillRect(-22,-22,44,44);c.restore();continue;
        }
        c.save();
        c.translate(x, y);
        for (let p = 0; p < 8; p++) {
          c.rotate(Math.PI / 4);
          c.fillStyle = floor ? (p % 2 ? '#bd7755' : '#507d75') : '#c38c744d';
          c.beginPath();
          c.ellipse(0, floor ? 34 : 16, floor ? 8 : 5, floor ? 24 : 13, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#a96848';
        c.beginPath();
        c.arc(0, 0, 6, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
  } else if (id === 6) {
    for (let i = 0; i < 256; i += 32) {
      c.fillStyle = '#86502a30';
      c.fillRect(i, 0, 9, 256);
      c.fillStyle = '#ffefd8';
      c.fillRect(i + 9, 0, 2, 256);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(w / 1.6, h / 1.6);
  return map;
}

class FinishLayer {
  private id = 0;
  private mesh?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  constructor(
    private parent: THREE.Group,
    private floor: boolean,
    private w: number,
    private h: number,
    private x: number,
    private y: number,
    private z: number,
    private yaw = 0,
  ) {}
  set(id: number, shared?: THREE.Texture) {
    if (this.id === id) return;
    this.id = id;
    if (this.mesh) {
      if (!this.mesh.userData.sharedPaint) this.mesh.material.map?.dispose();
      this.mesh.material.dispose();
      this.mesh.geometry.dispose();
      this.mesh.removeFromParent();
      this.mesh = undefined;
    }
    if (!id) return;
    const mat = new THREE.MeshStandardMaterial({ map: shared ?? pattern(this.floor, id, this.w, this.h), roughness: 0.86 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.w, this.h), mat);
    if(shared) {
      this.mesh.userData.sharedPaint=true;
      const uv=this.mesh.geometry.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*this.w,uv.getY(i)*this.h+.1);
    }
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.receiveShadow = true;
    this.mesh.rotation.set(this.floor ? -Math.PI / 2 : 0, this.yaw, 0);
    this.parent.add(this.mesh);
  }
}

export class RoomFinish {
  private zones: FloorZones;
  private layers: FinishLayer[];
  private floor: FinishLayer;
  private paint?: THREE.CanvasTexture;
  current = readLook();
  constructor(
    private layout: OwnerLayout,
    group: THREE.Group,
    left: THREE.Group,
    right: THREE.Group,
    back: THREE.Group,
  ) {
    const { width, depth, centerX, centerZ } = ownerRoomSize(layout.house);
    this.zones = new FloorZones(group,layout,pattern);
    this.floor = new FinishLayer(group, true, width, depth, centerX, 0.003, centerZ);
    this.layers = [
      new FinishLayer(back, false, width - 0.24, 2.82, centerX, 1.51, -2.548),
      new FinishLayer(left, false, depth - 0.19, 2.82, -3.454, 1.51, centerZ + 0.07, Math.PI / 2),
      new FinishLayer(right, false, depth - 0.19, 2.82, 3.454, 1.51, centerZ + 0.07, -Math.PI / 2),
    ];
  }
  apply(look: HomeLook) {
    if(this.current.wall!==look.wall) {
      this.paint?.dispose();
      this.paint=undefined;
      if(look.wall>=7) {
        const map=this.paint=new THREE.CanvasTexture(paintTile(look.wall));
        map.colorSpace=THREE.SRGBColorSpace;
        map.wrapS=map.wrapT=THREE.RepeatWrapping;
        map.anisotropy=4;
      }
    }
    this.current = look;
    this.layers.forEach((layer,i)=>layer.set(this.paint ? look.wall :
      look.sides?.[['back','left','right'][i]] ?? look.wall,this.paint));
    this.zones.apply(look.rooms);
    this.floor.set(look.floor);
    for (const p of this.layout.items) {
      if (p.jamb || p.id.startsWith('partition-')) {
        paintPanel(p.root,look.sides?.[p.id+'+'] ?? 0,look.sides?.[p.id+'-'] ?? 0,this.paint);
      }
      const value = look.colors[p.id] ?? 0;
      const tones=look.parts?.[p.id]??[];
      const finish=look.materials?.[p.id]??0;
      if(finish!==(p.root.userData.finish??0)||value!==(p.root.userData.homeTone??0) || (p.root.userData.parts??[]).join()!==tones.join())
        tintFurniture(p.root,value,tones,finish);
      applyAccessories(p,look);
    }
  }
}
