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
  if (p.mount === 'ceiling') {
    const points:MountPose[]=[];
    const size=ownerRoomSize(house);
    for(let x=-2;x<size.right-Math.max(.35,p.width/2+.1);x+=2)
      for(let z=1;z>size.back+Math.max(.35,p.depth/2+.1);z-=2)
        points.push({anchor:'ceiling:'+x+':'+z,x,z,y:2.89-(p.height??0),turn:0,label:'Plafon · '+(points.length+1)});
    return points;
  }
  if (p.mount === 'window') return [{anchor:'window',x:0,z:ownerRoomSize(house).back + .22,y:1.04,turn:0,roomWall:'back',label:'Jendela utama'}];
  if (p.mount === 'wall') return wallSlots(house).filter(s=>p.width <= s.width && (p.height ?? 0) <= s.height);
  if (p.mount === 'surface') {
    const poses: MountPose[]=[];
    for(const support of items) {
      if(support.top===undefined || support.id===p.id) continue;
      const max=Math.floor((support.width-p.width-.02)*50);
      for(const offset of new Set([0,-max,max,-Math.floor(max/2),Math.floor(max/2)])) {
        const pose=surfacePose(p,support,items,house,offset);
        if(pose) poses.push(pose);
      }
    }
    return poses;
  }
  return [];
}
// Offsets are centimetres in the support's local X axis. Old saves use the centre.
function surfacePose(p:Item,q:Item,items:readonly Item[],house:number,offset:number):MountPose|undefined {
  if(q.id===p.id || q.top===undefined || q.mount==='surface' ||
     p.width+Math.abs(offset)/50>q.width-.0199 || p.depth+Math.abs(p.inset??0)/50>q.depth-.0199) return;
  const shelf=q.mount==='wall' ? resolveMount(q,items,house) : undefined;
  if(q.mount==='wall' && !shelf) return;
  const base=shelf ?? q;
  const y=(shelf?.y??0)+q.top;
  if(y+(p.height??0)>2.89) return;
  const along=offset/100, inward=(shelf?q.depth/2:0)+(p.inset??0)/100;
  const a=base.turn*Math.PI/2;
  return {anchor:q.id,offset,inset:p.inset,turn:base.turn,y,roomWall:shelf?.roomWall,
    x:base.x+along*Math.cos(a)+inward*Math.sin(a),
    z:base.z+inward*Math.cos(a)-along*Math.sin(a),
    label:(q.label??q.id)+' · '+(offset===0?'Tengah':Math.abs(offset)+' cm '+(offset<0?'kiri':'kanan'))};
}

export function resolveMount(p: Item, items: readonly Item[], house: number): MountPose | undefined {
  if (p.mount==='surface') {
    const parent=items.find(q=>q.id===p.anchor);
    return parent && surfacePose(p,parent,items,house,p.offset??0);
  }
  if (p.mount === 'wall' && p.anchor?.includes('@')) return manualPose(p,items,house);
  return mountChoices(p,items,house).find(s=>s.anchor===p.anchor);
}
