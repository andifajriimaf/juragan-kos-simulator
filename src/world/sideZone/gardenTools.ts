import * as THREE from 'three';
import type { GardenCropId } from '../../types.ts';
import { Kit } from './gardenKit.ts';

const gold = 0xf3b653, teal = 0x288c83, cream = 0xffe1a6, wood = 0xae6231;

export function gardenTools(hoe: THREE.Group, pouch: THREE.Group, can: THREE.Group): void {
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.72});
  const h = new Kit(hoe,mat);
  h.cyl(0xd99450,0,.18,0,.034,.041,1.05);
  h.cyl(wood,0,.56,0,.046,.046,.28);
  for (const y of [.42,.68,-.28]) h.cyl(gold,0,y,0,.05,.05,.036);
  h.cyl(0x47585c,0,-.34,0,.054,.058,.094);
  h.box(0x53686c,0,-.37,.075,.17,.065,.18,.2);
  h.box(0x829597,0,-.414,.199,.272,.045,.147,.39);
  h.box(0xd7e4dc,0,-.446,.265,.278,.025,.035,.39);
  h.finish();

  const p = new Kit(pouch,mat);
  p.cyl(0xd59c5c,0,-.075,0,.139,.105,.15,10);
  p.cyl(0xeab877,0,.046,0,.072,.139,.095,10);
  p.cyl(cream,0,.139,0,.094,.052,.093,10);
  p.cyl(teal,0,.094,0,.081,.08,.04,10);
  for(const sign of [-1,1]){
    p.ball(teal,sign*.035,.095,.078,.046,.027,.023);
    p.cyl(cream,0,-.037,sign*.133,.078,.078,.012,12,Math.PI/2);
    p.box(0x4d793e,0,-.052,sign*.142,.012,.057,.009);
    for(const side of [-1,1]) p.add(new THREE.IcosahedronGeometry(1,0).scale(.036,.021,.01),
      0x518443,.025*side,-.021,sign*.143,0,0,side*.54);
  }
  p.finish();

  const g = new Kit(can,mat);
  g.cyl(teal,0,0,0,.17,.189,.3,14);
  g.cyl(0x195e60,0,.153,0,.145,.145,.008,14);
  for (const y of [-.14,.14]) g.cyl(gold,0,y,0,y<0?.195:.178,y<0?.195:.178,.022,14);
  g.add(new THREE.TorusGeometry(.134,.021,5,14,Math.PI),wood,0,.145,-.023,0,Math.PI/2);
  g.add(new THREE.TorusGeometry(.102,.018,5,12,Math.PI),gold,0,0,-.168,-Math.PI/2,0);
  g.cyl(teal,0,.044,.28,.031,.053,.354,8,Math.PI*.34);
  g.cyl(gold,0,.148,.469,.075,.033,.084,10,Math.PI*.34);
  g.cyl(cream,0,.17,.509,.072,.072,.011,10,Math.PI*.34);
  for(const side of [-1,1]) {
    g.ball(gold,side*.178,.003,0,.012,.034,.034);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      g.ball(cream,side*.18,.059*Math.sin(a),.059*Math.cos(a),.011,.025,.025);
    }
  }
  g.finish();
}

export function produceGeometry(crop: GardenCropId, material: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();
  const k = new Kit(group,material);
  if (crop==='wortel') {
    k.cyl(0xfa8122,0,-.024,0,.075,.009,.241,8);
  } else if (crop==='tomat') {
    k.add(new THREE.IcosahedronGeometry(1,1).scale(.122,.106,.122),0xe54a2f,0,0,0);
  } else if (crop==='cabai') {
    k.cyl(0xe83820,0,.035,0,.048,.033,.15,8);
    k.cyl(0xeb4026,.024,-.085,0,.035,.004,.114,7,0,0,.45);
  } else if (crop==='jagung') {
    k.ball(0xffc533,0,.02,0,.077,.163,.077);
    for(const y of [-.015,.036,.087]) k.cyl(0xffdf65,0,y,0,.067,.07,.012,10);
  }
  const leafy = crop==='kangkung'||crop==='sawi';
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    const length=leafy ? (crop==='sawi' ? .111 : .148) : crop==='jagung' ? .096 : crop==='wortel' ? .062 : .025;
    const width=crop==='sawi' ? .078 : leafy ? .028 : .024;
    const y=leafy ? .01 : crop==='jagung' ? -.065 : .105;
    k.add(new THREE.IcosahedronGeometry(1,0).scale(width,length,.023),
      i%2?0x76ad3e:0x42833b,Math.sin(a)*.045,y,Math.cos(a)*.045,
      crop === 'tomat' ? 1.34 : crop === 'sawi' ? .62 : .33, a);
  }
  if(leafy) k.cyl(0xb8d96b,0,-.09,0,.044,.028,.106);
  k.finish();
  return (group.children[0] as THREE.Mesh).geometry;
}
