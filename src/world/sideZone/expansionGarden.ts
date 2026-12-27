import * as THREE from 'three';
import { Kit } from './gardenKit.ts';

const timber = 0x975934, honey = 0xd89a57, cream = 0xffd58a;

export function expansionFence(k: Kit, hw: number, front: number, back: number, sale: boolean): void {
  const w = hw - .12;
  const post = (x: number, z: number) => {
    k.box(timber,x,.38,z,.135,.8,.135);
    k.cyl(honey,x,.81,z,.075,.133,.09,4,0,Math.PI/4);
    k.cyl(cream,x,.87,z,.04,.078,.04,4,0,Math.PI/4);
  };
  for (const z of [back,front]) {
    if (!sale && z===front) continue;
    for (let i=0;i<=10;i++) post(-w+2*w*i/10,z);
    for (const y of [.32,.61]) k.box(honey,0,y,z,2*w,.094,.08);
  }
  for (const x of [-w,w]) {
    if (!sale) post(x,front);
    const n = Math.ceil((back-front)/2);
    for (let i=1;i<n;i++) post(x,front+(back-front)*i/n);
    for (const y of [.32,.61]) k.box(honey,x,y,(front+back)/2,.08,.094,back-front);
  }
}

export function saleSignTrim(k: Kit, z: number): void {
  for (const x of [-1.06,1.06]) k.box(timber,x,1.12,z+.07,.145,2.25,.14);
  for (const y of [1.08,2.22]) k.box(honey,0,y,z,2.39,.095,.18);
  for (const side of [-1,1]) {
    k.box(0xb35433,0,2.35,z+side*.22,2.68,.084,.5,side*.41);
    k.box(timber,side*1.14,1.65,z,.09,1.12,.14);
    for (let i=0;i<8;i++) {
      const x=side*(1.44+i*.25), h=.23+.12*Math.sin(i*4);
      k.ball(i%2 ? 0x739941:0x548448,x,.15,z,.22,.2,.21);
      k.ball(i%3 ? 0xffbb55:0xffebe3,x,.2+h,z-.08,.095,.085,.095);
    }
  }
  k.box(0xdd8049,0,2.47,z,2.76,.085,.105);
}

// Four short beds, seven plants per bed. Shared across all three sizes.
export function expansionRows() {
  const parent = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92});
  const k = new Kit(parent,mat);
  const vertices: number[] = [], colors: number[] = [];
  const tint = new THREE.Color();
  function point(x:number,y:number,z:number,color:number,shade:number) {
    vertices.push(x,y,z);
    tint.setHex(color).multiplyScalar(shade);
    colors.push(tint.r,tint.g,tint.b);
  }
  for (let bed=0;bed<4;bed++) {
    const center=(bed-1.5)*5.31;
    k.box(timber,center,.16,0,4.97,.18,.82);
    k.box(0x87502f,center,.239,0,4.82,.08,.715);
    for (const side of [-1,1]) {
      k.box(honey,center,.195,side*.411,4.96,.065,.037);
      for (const dx of [-2.44,0,2.44]) k.box(0xb36e39,center+dx,.18,side*.39,.104,.23,.095);
    }
    for (let i=0;i<7;i++) {
      const x=center+(i-3)*.681, z=.044*Math.sin(i*7+bed);
      const height=(bed===1 ? .49 : bed===3 ? .39 : .29)+.05*Math.sin(i*3.8+bed);
      // The open base sits below the soil surface.
      k.add(new THREE.ConeGeometry(.327,.076,7,1,true),0x9e603c,x,.314,z);
      if (bed===1) {
        k.add(new THREE.CylinderGeometry(.016,.025,.43,4,1,true),0x66863a,x,.5,z);
        for (const side of [-1,1]) k.ball(i%3 ? 0xf04e32:0xff943c,x+side*.1,.52+side*.05,z-.11,.09,.085,.09);
      }
      if (bed===3) k.cyl(0xfa8828,x,.362,z,.093,.061,.115,5);
      const green=[0x84bf44,0x4b923c,0x52a657,0x77ac39][bed];
      for (let j=0;j<6;j++) {
        const a=j*Math.PI/3+i*2.34, dx=Math.cos(a), dz=Math.sin(a);
        const r=(bed === 3 ? .15 : .30)*(j % 2 ? .78 : 1);
        const w=bed === 3 ? .045 : .122;
        const y=.34+(bed === 3 ? .09 : 0);
        const h=height*(j%2?1.15:.78);
        // Each folded leaf uses two triangles and a lighter tip.
        const edge=(side:number)=>point(x+dx*r*.59-side*dz*w,y+h*.53,z+dz*r*.59+side*dx*w,green,.87);
        for (const side of [-1,1]) {
          point(x,y,z,green,.55);
          edge(side);
          point(x+dx*r,y+h,z+dz*r,green,1.44);
        }
      }
    }
  }
  k.finish();
  const beds = (parent.children[0] as THREE.Mesh).geometry;
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  leaves.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  leaves.computeVertexNormals();
  return {beds, leaves, mat};
}
