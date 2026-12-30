// Dekorasi V3: jalur tanah, pompa air, pagar, peralatan dan bunga. Static mesh per tahap.
import * as THREE from 'three';
import { buildGardenPump } from './gardenPump.ts';
import { GARDEN_PUMP, FIELD_CENTER_X, FIELD_WEST_X, FIELD_EAST_X, FIELD_PATH_WIDTH, FIELD_REAR_Z, FIELD_FRONT_Z } from '../../game/sideZone/lakeMapLayout.ts';
import { Kit } from './gardenKit.ts';
import type { AABB } from '../KosWorld';
import { FIELD_BACK_Z as BACK_Z, gardenUpgradePosition, isGardenAreaCleared } from '../../game/sideZone/gardenField.ts';
import { disposeObject3D } from '../disposeObject.ts';

const WOOD=0x95613b, LIGHT=0xc79456, DARK=0x543522, ROOF=0xab593d, GREEN=0x527b51;
const LEFT=FIELD_WEST_X, RIGHT=FIELD_EAST_X;
const pathY=.012;
function fence(k:Kit,x1:number,z1:number,x2:number,z2:number):void{
  const dx=x2-x1,dz=z2-z1,L=Math.hypot(dx,dz),a=Math.atan2(-dz,dx),n=Math.ceil(L/1.7);
  for(let i=0;i<=n;i++){const x=x1+dx*i/n,z=z1+dz*i/n;k.box(WOOD,x,.4,z,.13,.8,.13);k.box(LIGHT,x,.82,z,.18,.07,.18)}
  for(const y of [.3,.59])k.box(0xe4ae6e,(x1+x2)/2,y,(z1+z2)/2,L,.085,.085,0,a);
}
function dirtPath(k:Kit,x1:number,z1:number,x2:number,z2:number,w:number):void{
  const L=Math.hypot(x2-x1,z2-z1),yaw=Math.atan2(z1-z2,x2-x1);
  const count=Math.ceil(L/.48);
  const outline=new THREE.Shape();
  for (const side of [1,-1]) {
    for (let i=0;i<=count;i++) {
      const t=side===1?i/count:1-i/count;
      const along=(t-.5)*L;
      const edge=side*w*(.48+.028*Math.sin(i*1.21+x1))+.04*Math.sin(t*8);
      if (side===1 && !i) outline.moveTo(along,edge);
      else outline.lineTo(along,edge);
      if (i===0 || i===count) continue;
      const x=x1+t*(x2-x1), z=z1+t*(z2-z1);
      const d=edge*(i % 3 === 0 ? .65 : 1.04);
      const size=.028+.012*(i%3);
      k.ball(i%2?0xe3c499:0x987454,x-d*Math.sin(yaw),.026,z-d*Math.cos(yaw),size,.024,size*.8);
    }
  }
  outline.closePath();
  const y=pathY+.009+Math.abs(Math.sin(x1+z2))*.002;
  k.add(new THREE.ShapeGeometry(outline),0xcba573,(x1+x2)/2,y,(z1+z2)/2,-Math.PI/2,yaw);
}
function flowers(k:Kit,x:number,z:number,seed:number):void{
  for(let i=0;i<4;i++){const a=i*2.4+seed,rx=x+Math.cos(a)*.16,rz=z+Math.sin(a)*.13,h=.18+.06*(i%3);k.cyl(GREEN,rx,h/2,rz,.018,.02,h,5);k.ball(i%2?0xf0cb6e:0xfff2cd,rx,h+.035,rz,.083,.06,.083)}
}
function collider(x1:number,z1:number,x2:number,z2:number,padding=.13):AABB{
  return {minX:Math.min(x1,x2)-padding,maxX:Math.max(x1,x2)+padding,minZ:Math.min(z1,z2)-padding,maxZ:Math.max(z1,z2)+padding,floor:1};
}

export class GardenFieldDecor {
  public readonly group=new THREE.Group();
  public readonly pumpTrigger: THREE.Mesh;
  private readonly levels:THREE.Group[]=[];
  private readonly boundaries:THREE.Group[]=[];
  private readonly fences:AABB[][]=[];
  private readonly activeColliders:AABB[]=[];
  private readonly originals=new Map<THREE.InstancedMesh,THREE.Matrix4[]>();
  private lastLevel=0;
  private readonly upgradeMarker=new THREE.Group();
  private readonly mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93});
  constructor(){
    this.group.name='garden_field_cozy_v3';
    // Pot bertanda tambah mengikuti titik perluasan, tanpa tiang di jalur pemain.
    const pot=new Kit(this.upgradeMarker,this.mat);
    pot.cyl(ROOF,0,.22,0,.32,.23,.44,10);
    pot.cyl(0xdb8856,0,.43,0,.35,.35,.09,10);
    pot.cyl(DARK,0,.48,0,.3,.3,.025,10);
    pot.box(GREEN,0,.59,0,.04,.22,.04);
    for(const side of [-1,1]){
      const leaf=new THREE.IcosahedronGeometry(1,0).scale(.19,.085,.1);
      pot.add(leaf,side>0?0x94ba51:GREEN,side*.14,.69,0,0,0,side*.52);
    }
    pot.box(0xffedac,0,.23,.305,.26,.075,.055);
    pot.box(0xffedac,0,.23,.31,.075,.26,.055);
    pot.finish();
    this.group.add(this.upgradeMarker);
    for(let i=0;i<5;i++){const g=new THREE.Group(),boundary=new THREE.Group();this.group.add(g,boundary);this.levels.push(g);this.boundaries.push(boundary);this.fences.push([])}
    const base=new Kit(this.levels[0],this.mat);
    this.pumpTrigger = buildGardenPump(base);
    this.group.add(this.pumpTrigger);
    const {x,z} = GARDEN_PUMP;
    flowers(base,x-1.18,z,.5);
    flowers(base,x+1.26,z-.36,2);
    flowers(base,-6.56,4.32,3);
    dirtPath(base,FIELD_CENTER_X,FIELD_FRONT_Z,FIELD_CENTER_X,FIELD_REAR_Z,FIELD_PATH_WIDTH);
    base.finish();
    for(let i=0;i<5;i++){
      const boundary=new Kit(this.boundaries[i],this.mat);
      // Last fence is the permanent sale-lot boundary, built by the lot itself.
      if(i<4){
        fence(boundary,LEFT,BACK_Z[i],RIGHT,BACK_Z[i]);boundary.finish();
        this.fences[i].push(collider(LEFT,BACK_Z[i],RIGHT,BACK_Z[i]));
      }
      if(i===0)continue;
      const k=new Kit(this.levels[i],this.mat);
      // Small flowers along the outer edge instead of in the new bed rows.
      flowers(k,FIELD_WEST_X+.22,BACK_Z[i]+.28,i);k.finish();
    }
  }
  /** Call only when tier changes. Locked land retains its natural scatter. */
  sync(level:number,scene:THREE.Scene,colliders:AABB[]):void{
    if(level===this.lastLevel)return;this.lastLevel=level;
    const nextCell=level<5 ? gardenUpgradePosition(level) : null;
    this.upgradeMarker.visible=Boolean(nextCell);
    if(nextCell)this.upgradeMarker.position.set(nextCell.x,0,nextCell.z);
    for(const c of this.activeColliders){const index=colliders.indexOf(c);if(index>=0)colliders.splice(index,1)}
    this.activeColliders.length=0;
    for(let i=0;i<5;i++){
      this.levels[i].visible=i<level;this.boundaries[i].visible=i===level-1;
      if(i===level-1)this.activeColliders.push(...this.fences[i]);

    }
    const {x,z} = GARDEN_PUMP;
    this.activeColliders.push(
      collider(x-.66,z-.66,x+.66,z+.66,0),
      collider(x+.66,z+.08,x+1.07,z+.5,0),
    );
    for (const side of [-1,1]) {
      const post = x+side*1.04;
      this.activeColliders.push(collider(post,z-.48,post,z-.48,.075));
    }
    colliders.push(...this.activeColliders);
    const position=new THREE.Vector3(),hidden=new THREE.Matrix4().makeScale(0,0,0);
    for(const id of ['left-lot-rocks','left-lot-wild-grass']){
      const mesh=scene.getObjectByName(id);if(!(mesh instanceof THREE.InstancedMesh))continue;
      let originals=this.originals.get(mesh);
      if(!originals){originals=[];for(let i=0;i<mesh.count;i++){const matrix=new THREE.Matrix4();mesh.getMatrixAt(i,matrix);originals.push(matrix)}this.originals.set(mesh,originals)}
      originals.forEach((matrix,i)=>{position.setFromMatrixPosition(matrix);mesh.setMatrixAt(i,isGardenAreaCleared(position.x,position.z,level)?hidden:matrix)});
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  public dispose():void{disposeObject3D(this.group);this.group.removeFromParent();this.originals.clear()}
}
