import { manualPose } from './ownerWallFaces.ts';
import type { Item, Placement } from './ownerDecor.ts';
import { OWNER_ROOM_ANNEX_WIDTH, ownerRoomSize } from './ownerRoom.ts';

export interface MountPose extends Placement { y: number; roomWall?: 'left' | 'right' | 'back'; label: string }
interface WallSlot extends MountPose { width: number; height: number }
export function wallSlots(house: number): WallSlot[] {
  const size = ownerRoomSize(house);
  const right = size.right - .16;
  const back = size.back + .16;
  const slots: WallSlot[] = [
    {anchor:'left-1', x:-3.44,z:-1.7,y:1.48,turn:1,width:1.25,height:1.30,roomWall:'left',label:'Dinding kiri · belakang'},
    {anchor:'left-2', x:-3.44,z:-.15,y:1.48,turn:1,width:1.25,height:1.30,roomWall:'left',label:'Dinding kiri · tengah'},
    {anchor:'left-3', x:-3.44,z:1.38,y:1.58,turn:1,width:1.15,height:1.2,roomWall:'left',label:'Dinding kiri · depan'},
    {anchor:'right-1',x:right,z:0,y:1.48,turn:3,width:1.35,height:1.30,roomWall:'right',label:'Dinding kanan · tengah'},
    {anchor:'back-1',x:-2.96,z:back,y:1.48,turn:0,width:.75,height:1.30,roomWall:'back',label:'Dinding belakang · kiri'},
    {anchor:'back-2',x:2.95,z:back,y:1.48,turn:0,width:.75,height:1.30,roomWall:'back',label:'Dinding belakang · kanan'},
  ];
  for(let n=1;n<house;n++) slots.push({anchor:'annex-'+n,x:3.6+(n-.5)*OWNER_ROOM_ANNEX_WIDTH,z:back,y:1.48,turn:0,width:1.75,height:1.30,roomWall:'back',label:'Dinding ruang tambahan '+n});
  return slots;
}
export function mountChoices(p: Item, items: readonly Item[], house: number): MountPose[] {
  if (p.mount === 'window') return [{anchor:'window',x:0,z:ownerRoomSize(house).back + .22,y:1.04,turn:0,roomWall:'back',label:'Jendela utama'}];
  if (p.mount === 'wall') return wallSlots(house).filter(s=>p.width <= s.width && (p.height ?? 0) <= s.height);
  if (p.mount === 'surface') return items.filter(q => q.id!==p.id && q.top!==undefined &&
    p.width <= q.width-.02 && p.depth <= q.depth-.02).map(q=>({anchor:q.id,x:q.x,z:q.z,y:q.top!,turn:q.turn,label:'Atas '+(q.label ?? q.id)}));
  return [];
}
export function resolveMount(p: Item, items: readonly Item[], house: number): MountPose | undefined {
  if (p.mount === 'wall' && p.anchor?.includes('@')) return manualPose(p,items,house);
  return mountChoices(p,items,house).find(s=>s.anchor===p.anchor);
}
