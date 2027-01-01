import * as THREE from 'three';
import { floorPlan, joinStroke, wallStroke } from '../game/core/ownerFloorPlan.ts';
import { nextPartitionId, PARTITIONS } from '../game/core/ownerPartitions.ts';
import { layoutError } from '../game/core/ownerDecorTrade.ts';
import type { OwnerLife } from '../game/core/ownerLife.ts';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import type { Furniture } from '../world/ownerLayout';

export function construction(ui: HTMLElement, room: OwnerRoomScene, life: OwnerLife,
  before:()=>void, after:(panel?:Furniture)=>void, invalidate:()=>void) {
  const {layout}=room;
  const bar=document.createElement('div'), label=document.createElement('span'), cancel=document.createElement('button');
  bar.className='decor-construction';
  cancel.textContent='Batal';
  bar.append(label,cancel);
  ui.append(bar);
  const ghost=new THREE.Mesh(new THREE.BoxGeometry(1,.08,.2),
    new THREE.MeshBasicMaterial({color:0x77ba80,depthTest:false,transparent:true,opacity:.86}));
  ghost.renderOrder=12;
  ghost.visible=false;
  room.group.add(ghost);
  let mode:'wall'|number='wall', pointer=-1, x=0,z=0;
  function stop() {
    pointer=-1;
    ghost.visible=false;
    bar.hidden=true;
    ui.classList.remove('building-room');
    invalidate();
  }
  stop();
  cancel.onclick=stop;
  function start(action:'wall'|number) {
    mode=action;
    bar.hidden=false;
    ui.classList.add('building-room');
    label.textContent=action==='wall'?'Tarik dari awal ke ujung tembok':'Ketuk lantai di dalam ruangan';
  }
  function preview(point:THREE.Vector3) {
    const pose=joinStroke(wallStroke(layout.house,x,z,point.x,point.z),layout.partitions);
    ghost.position.set(pose.x,.12,pose.z);
    ghost.rotation.y=pose.turn*Math.PI/2;
    ghost.scale.x=Math.max(.1,pose.span);
    ghost.visible=true;
    const id=nextPartitionId('wall',layout.partitions);
    const error=!id ? 'Batas partisi tercapai' : pose.span<.5 ? 'Tarik minimal 0,5 m' :
      layoutError([...layout.items,{id,...PARTITIONS.wall,...pose,width:pose.span,solid:true}],layout.house,false);
    ghost.material.color.setHex(error?0xc05240:0x5dad69);
    label.textContent=error || 'Tembok · '+pose.span.toFixed(1)+' m';
    invalidate();
    return error ? undefined : pose;
  }
  function end(id:number,point:THREE.Vector3) {
    if(pointer!==id) return;
    pointer=-1;
    if(mode==='wall') {
      const pose=preview(point);
      ghost.visible=false;
      if(!pose) return;
      before();
      const panel=layout.drawWall(pose);
      stop();
      after(panel);
    } else {
      const plan=floorPlan(layout.house,layout.partitions);
      const target=plan.at(point.x,point.z);
      if(target<=0) {label.textContent='Ketuk area lantai yang kosong';return}
      const rooms=(life.look.rooms??[]).filter(s=>plan.at(s.x,s.z)!==target);
      if(mode) rooms.push({x:point.x,z:point.z,finish:mode});
      before();
      life.look.rooms=rooms.slice(-64);
      stop();
      after();
    }
  }
  return {
    start, stop, end,
    get active(){return !bar.hidden},
    begin(id:number,p:THREE.Vector3) {
      pointer=id; x=p.x;z=p.z;
      if(mode==='wall') preview(p);
    },
    move(id:number,p:THREE.Vector3) { if(pointer===id && mode==='wall') preview(p) },
    interrupted(){ if(pointer!==-1) stop() },
    dispose(){stop();ghost.removeFromParent();ghost.geometry.dispose();ghost.material.dispose()},
  };
}
