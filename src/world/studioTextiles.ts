import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {Furniture} from './ownerLayout';
import type {HomeLook} from '../game/core/ownerLife.ts';
import type {Portrait} from '../game/core/studioDesign.ts';

function photo(p:Portrait){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const c=canvas.getContext('2d')!;
  function circle(x:number,y:number,r:number,col:number){
    c.fillStyle='#'+col.toString(16).padStart(6,'0');
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  }
  c.fillStyle='#f9edd3';c.fillRect(0,0,256,256);
  circle(128,119,104,0xcfe1cb);circle(128,236,88,p.shirt);
  const human=p.kind==='human';
  circle(128,102,70,p.hair);
  if(!human)for(const x of [69,187])circle(x,65,p.kind==='cat'?26:33,p.hair);
  circle(128,114,62,p.skin);
  if(human)for(const x of [98,131,160])circle(x,60,24,p.hair);
  for(const x of [104,152]){
    circle(x,115,7,0x362623);circle(x+2,113,2,0xffffff);circle(x,132,6,0xef9b84);
  }
  if(!human)circle(128,131,8,p.hair);
  c.strokeStyle='#452d26';c.lineWidth=4;c.beginPath();c.arc(128,133,15,.37,2.77);c.stroke();
  c.fillStyle='#fff4da';c.fillRect(0,210,256,46);
  c.fillStyle='#493829';c.font='bold 22px sans-serif';c.textAlign='center';c.fillText(p.name,128,241,230);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map});
  mat.addEventListener('dispose',()=>map.dispose());
  const plane=new T.Mesh(new T.PlaneGeometry(.472,.487),mat);
  plane.position.set(0,.27,.066);
  return plane;
}

function throwSet(p:Furniture,n:number){
  const bed=p.id==='bed'||p.sku==='queenBed'||p.sku==='bed';
  const tint=[0,0x729887,0xad6047,0xe4ac57][n];
  const parts:T.BufferGeometry[]=[];
  function piece(w:number,h:number,d:number,x:number,y:number,z:number,col:number,r=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d).toNonIndexed();
    g.translate(x,y,z);
    const color=new T.Color(col);
    const attr=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for(let i=0;i<attr.count;i++)attr.setXYZ(i,color.r,color.g,color.b);
    g.setAttribute('color',attr);parts.push(g);
  }
  const count=n===2?2:1;
  for(let i=0;i<count;i++){
    const x=count===2?(i?1:-1)*p.width*.19:bed?0:-p.width*.19;
    const y=bed?.66:.63,z=bed?-.48:-.06;
    const width=Math.min(.42,p.width*.32);
    piece(width,bed?.18:.31,.21,x,y,z,tint,.074);
    piece(width*.48,.035,.022,x,y,z+.1,0xffe2ae);
  }
  if(bed||n===3){
    const w=bed?p.width*.94:p.width*.45,y=bed?.594:.488,z=bed?.646:.14;
    piece(w,.057,.42,0,y,z,tint,.026);
    for(let j=-2;j<=2;j++)piece(w*.96,.005,.012,0,y+.029,z+j*(n===2?.06:.035),0xffeac8);
  }
  const geom=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.95}));
}

export function applyAccessories(p:Furniture,look:HomeLook){
  const kind=p.sku??p.id;
  const portrait=kind==='snapshot'?look.photos?.[p.id]:undefined;
  const fabric=['bed','queenBed','sofa','loungeSeat'].includes(kind)?look.fabric?.[p.id]:0;
  const key=portrait?JSON.stringify(portrait):fabric||0;
  if((p.root.userData.accessory??0)===key)return;
  const old=p.root.children.find(o=>o.name==='studio-extra');
  if(old instanceof T.Mesh){old.removeFromParent();old.geometry.dispose();old.material.dispose()}
  const model=portrait?photo(portrait):fabric?throwSet(p,fabric):null;
  if(model){
    model.name='studio-extra';
    model.geometry.addEventListener('dispose',()=>model.material.dispose());
    p.root.add(model);
  }
  p.root.userData.accessory=key;
}
