import * as THREE from 'three';
import { GARDEN_PUMP } from '../../game/sideZone/lakeMapLayout.ts';
import { tagInteractable } from '../kosUtils.ts';
import type { Kit } from './gardenKit.ts';

// All visible parts share the garden's static vertex-colour batch.
export function buildGardenPump(k: Kit): THREE.Mesh {
  const {x,z} = GARDEN_PUMP;
  const wood = 0xa16537, band = 0x574837, iron = 0x306a50, mint = 0x8fc68d;
  for (const side of [-1,1]) {
    k.box(wood,x+side*1.04,1.15,z-.48,.14,2.3,.14);
    k.box(wood,x+side*1.04,2.22,z-.32,.14,.13,1.28);
    for (let i=0;i<8;i++) {
      k.box(i%2 ? 0xc9603c : 0xda7046,x-1.19+i*.34,2.42,z-.32+side*.42,.338,.12,.94,side*.41);
    }
  }
  k.box(0xe37d4c,x,2.62,z-.32,2.76,.13,.17);
  k.box(wood,x,2.19,z-.48,2.36,.16,.15);

  // Oak tub, clear water, hand pump and a short stream with a ripple.
  k.add(new THREE.CylinderGeometry(.65,.56,.62,16,1,true),wood,x,.34,z);
  for (const y of [.16,.52]) {
    const r = .58+y*.15;
    k.cyl(band,x,y,z,r,r-.01,.072,16);
  }
  k.cyl(0xc9894c,x,.65,z,.665,.665,.075,16);
  k.add(new THREE.CircleGeometry(.596,16),0x53cfcd,x,.699,z,-Math.PI/2);
  const px = x-.31;
  k.cyl(iron,px,1.05,z-.16,.097,.135,.74,10);
  for (const y of [.76,1.24,1.43]) k.cyl(0x234e3e,px,y,z-.16,.143,.143,.065,10);
  k.cyl(iron,px+.22,1.29,z-.16,.064,.064,.46,8,0,0,Math.PI/2);
  k.cyl(iron,px+.42,1.23,z-.16,.065,.078,.16);
  k.cyl(iron,px-.16,1.48,z-.16,.04,.045,.39,7,0,0,1.29);
  k.cyl(0x264f3b,px-.45,1.31,z-.16,.045,.056,.53,7,0,0,-.51);
  k.cyl(0xa2eced,x+.11,.924,z-.16,.048,.03,.46,7);
  k.add(new THREE.RingGeometry(.135,.164,12),0xc2f9ef,x+.11,.705,z-.16,-Math.PI/2);

  // Small watering can beside the tub.
  const cx=x+.87, cz=z+.29;
  k.cyl(mint,cx,.26,cz,.175,.20,.38,10);
  k.add(new THREE.CircleGeometry(.13,10),iron,cx,.456,cz,-Math.PI/2);
  k.add(new THREE.TorusGeometry(.15,.028,5,10,Math.PI),mint,cx,.44,cz);
  k.cyl(mint,cx-.2,.29,cz+.12,.038,.067,.35,7,0,0,.84);
  k.cyl(mint,cx-.34,.41,cz+.12,.083,.045,.09,7,0,0,.84);

  for (const [dx,dz] of [[-.58,.73],[.11,.86],[.89,.46],[1.56,.45],[2.2,.22],[2.86,.08],[3.54,.03]]) {
    const stone = new THREE.CylinderGeometry(.32,.36,.085,7).scale(1.05,1,.81);
    k.add(stone,dx>2 ? 0xc1ab85 : 0xd2bb92,x+dx,.035,z+dz,0,dx);
  }
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(1.58,1.6,1.36),new THREE.MeshBasicMaterial({visible:false}));
  trigger.position.set(x,.8,z);
  tagInteractable(trigger,{id:'left_lot_water_pump',kind:'left_lot_water_pump',label:'💧 Isi ulang alat siram'});
  return trigger;
}
