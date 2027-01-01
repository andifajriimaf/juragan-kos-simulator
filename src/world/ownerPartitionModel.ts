import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { swatches } from '../game/core/ownerLife.ts';
import { isDoor, PARTITIONS, type PartitionKind } from '../game/core/ownerPartitions.ts';

// Satu mesh per sekat supaya bisa dipendekkan sendiri saat menutupi Juragan.
export function buildPartition(kind: PartitionKind) {
  const { width, height, depth } = PARTITIONS[kind];
  const root = new THREE.Group();
  root.userData.ownMaterials = true;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  function panel(w: number, h: number, d: number, x: number, y: number, tint: number) {
    const geom = new THREE.BoxGeometry(w, h, d);
    const color = new THREE.Color(tint);
    const colors = new THREE.BufferAttribute(new Float32Array(geom.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    geom.setAttribute('color', colors);
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(x, y, 0);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  const walnut = 0x895436, honey = 0xc28b58;
  panel(width, 0.14, depth, 0, 0.07, walnut);
  panel(width, 0.08, depth, 0, height - 0.04, honey);
  const door = isDoor(kind);
  if (door || kind === 'window') {
    if (door) {
      const base = root.children[0];
      root.remove(base);
      if (base instanceof THREE.Mesh) base.geometry.dispose();
    }
    const top = door ? 2.26 : 2.32;
    const gap = door ? 1 : 1.46;
    const side = (width-gap)/2;
    panel(width,height-top-.08,.17,0,(height+top-.08)/2,0xffedce);
    panel(gap+.16,.09,.2,0,top-.045,walnut);
    for(const dir of [-1,1]) {
      panel(side,top,.17,dir*(gap+side)/2,top/2,0xffedce);
      panel(.075,top,.2,dir*(gap+.075)/2,top/2,walnut);
    }
    if (kind === 'arch') {
      // Smooth shallow arch above a clear 1 m wide passage.
      const shape = new THREE.Shape();
      shape.moveTo(-.5,0);
      shape.bezierCurveTo(-.5,.42,.5,.42,.5,0);
      shape.lineTo(.5,.36);
      shape.lineTo(-.5,.36);
      shape.closePath();
      const arch = new THREE.ExtrudeGeometry(shape,{depth:.19,bevelEnabled:false,curveSegments:24});
      arch.translate(0,1.81,-.095);
      const tint = new THREE.Color(honey);
      const colors = new THREE.Float32BufferAttribute(new Float32Array(arch.attributes.position.count*3),3);
      for(let i=0;i<colors.count;i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
      arch.setAttribute('color',colors);
      root.add(new THREE.Mesh(arch,material));
    }
    if (kind==='window') {
      panel(gap,.89,.17,0,.445,0xffedce);
      panel(gap+.18,.1,.2,0,.94,honey);
      panel(.045,1.24,.11,0,1.61,walnut);
      panel(gap,.045,.11,0,1.78,walnut);
    }
  } else if (kind === 'slats') {
    panel(width, 0.48, 0.14, 0, 0.38, 0x829474);
    panel(width, 0.06, depth, 0, 0.65, walnut);
    for (let i = 0; i < 11; i++) panel(0.07, height - 0.76, 0.12, (i - 5) * 0.145, height / 2 + 0.3, honey);
  } else {
    panel(width, height - 0.22, 0.17, 0, height / 2 + 0.03, kind === 'low' ? 0x98ae90 : 0xffedce);
    panel(width, 0.04, depth, 0, 0.76, honey);
    for (const side of [-1, 1]) panel(0.05, 0.6, 0.19, side * (width / 2 - 0.025), 0.44, walnut);
  }
  return root;
}

// Merge both sides of the stiles, rails and recessed timber panels once per leaf.
export function addDoorDetail(leaf:THREE.Mesh,dir:number,glass:boolean) {
  const parts:THREE.BoxGeometry[]=[];
  function strip(w:number,h:number,x:number,y:number) {
    const piece=new THREE.BoxGeometry(w,h,.106);
    piece.translate(x,y,0);
    parts.push(piece);
  }
  for(const sign of [-1,1]) {
    strip(.036,2.17,.23*sign,0);
    strip(.43,.06,0,sign*1.05);
    if(!glass) strip(.32,.79,0,.5*sign);
  }
  strip(.43,.055,0,0);
  strip(.042,.19,-dir*.165,-.04);
  const geometry=mergeGeometries(parts);
  for(const part of parts) part.dispose();
  leaf.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:glass?0x557768:0x905432,roughness:.66})));
}

const paintBase = new WeakMap<THREE.BufferGeometry,Float32Array>();
export function paintPanel(root:THREE.Group,front:number,back:number,paint?:THREE.Texture) {
  const key=paint ? paint.uuid+'@'+root.scale.x : front*10+back;
  if ((root.userData.sidePaint ?? 0)===key) return;
  root.userData.sidePaint=key;
  const tones=[front,back].map(n=>n ? new THREE.Color(swatches[n]) : null);
  for (const mesh of root.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const geometry:THREE.BufferGeometry=mesh.geometry;
    const {color,normal,uv,position}=geometry.attributes;
    if(!color || !normal) continue;
    if(mesh.material instanceof THREE.MeshStandardMaterial) {
      const changed=!!mesh.material.map!==!!paint;
      mesh.material.map=paint??null;
      if(changed) mesh.material.needsUpdate=true;
    }
    let base=paintBase.get(geometry);
    if(!base) {
      base=new Float32Array(color.array);
      paintBase.set(geometry,base);
    }
    for(let i=0;i<color.count;i++) {
      const z=normal.getZ(i);
      if(paint) uv.setXY(i,.5,.5);
      if(Math.abs(z)<.99) continue;
      const j=i*3;
      // Keep the honey trim, mullions and baseboard in their original wood.
      if(base[j]<.94 && base[j+1]<.4) continue;
      if(paint) {
        color.setXYZ(i,1,1,1);
        uv.setXY(i,(position.getX(i)+mesh.position.x)*root.scale.x,position.getY(i)+mesh.position.y);
        continue;
      }
      const tone=tones[z>0 ? 0 : 1];
      if(tone) color.setXYZ(i,tone.r,tone.g,tone.b);
      else color.setXYZ(i,base[j],base[j+1],base[j+2]);
    }
    if(paint) uv.needsUpdate=true;
    color.needsUpdate=true;
  }
}
