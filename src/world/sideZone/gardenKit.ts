import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class Kit {
  private readonly parts:THREE.BufferGeometry[]=[];
  private readonly tint=new THREE.Color();
  private readonly group: THREE.Group;
  private readonly mat: THREE.MeshStandardMaterial;
  constructor(group: THREE.Group, mat: THREE.MeshStandardMaterial) {
    this.group = group;
    this.mat = mat;
  }
  add(input:THREE.BufferGeometry,color:number,x:number,y:number,z:number,rx=0,ry=0,rz=0):void {
    const geometry=input.index?input.toNonIndexed():input.clone();
    geometry.deleteAttribute('uv');geometry.rotateX(rx);geometry.rotateY(ry);geometry.rotateZ(rz);geometry.translate(x,y,z);
    const n=geometry.attributes.position.count, a=new Float32Array(n*3);this.tint.setHex(color);
    for(let i=0;i<n;i++){a[i*3]=this.tint.r;a[i*3+1]=this.tint.g;a[i*3+2]=this.tint.b}
    geometry.setAttribute('color',new THREE.BufferAttribute(a,3));this.parts.push(geometry);input.dispose();
  }
  box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0):void{this.add(new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz)}
  cyl(c:number,x:number,y:number,z:number,rt:number,rb:number,h:number,n=8,rx=0,ry=0,rz=0):void{this.add(new THREE.CylinderGeometry(rt,rb,h,n),c,x,y,z,rx,ry,rz)}
  ball(c:number,x:number,y:number,z:number,sx:number,sy:number,sz:number):void{const g=new THREE.IcosahedronGeometry(1,0);g.scale(sx,sy,sz);this.add(g,c,x,y,z)}
  finish(shadow=false):void{if(!this.parts.length)return;const g=mergeGeometries(this.parts);if(g){const m=new THREE.Mesh(g,this.mat);m.castShadow=shadow;m.receiveShadow=true;m.updateMatrix();m.matrixAutoUpdate=false;this.group.add(m)}for(const p of this.parts)p.dispose();this.parts.length=0}
}
