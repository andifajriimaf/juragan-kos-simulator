// Dekorasi V3: jalur tanah, gudang, pagar, peralatan dan bunga. Static mesh per tahap.
import * as THREE from 'three';
import { Kit } from './gardenKit.ts';
import type { AABB } from '../KosWorld';
import { FIELD_BACK_Z as BACK_Z, gardenUpgradePosition, isGardenAreaCleared } from '../../game/sideZone/gardenField.ts';
import { makeCanvasTexture } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';

const WOOD=0x95613b, LIGHT=0xc79456, DARK=0x543522, ROOF=0xab593d, GREEN=0x527b51, IRON=0x62766f;
const FRONT_Z=-4.4;

const LEFT=-12.8, RIGHT=5.35;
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
      const edge=side*w*(.48+.055*Math.sin(i*2.35+x1))+.04*Math.sin(t*8);
      if (side===1 && !i) outline.moveTo(along,edge);
      else outline.lineTo(along,edge);
      if (i===0 || i===count) continue;
      const x=x1+t*(x2-x1), z=z1+t*(z2-z1);
      const d=edge*(i % 3 === 0 ? .65 : 1.04);
      const size=.035+.02*(i%3);
      k.ball(i%2?0xe3c499:0x987454,x-d*Math.sin(yaw),.026,z-d*Math.cos(yaw),size,.024,size*.8);
    }
  }
  outline.closePath();
  const y=pathY+.009+Math.abs(Math.sin(x1+z2))*.002;
  k.add(new THREE.ShapeGeometry(outline),0xc39d6b,(x1+x2)/2,y,(z1+z2)/2,-Math.PI/2,yaw);
}
function barrel(k:Kit,x:number,z:number):void{
  k.cyl(WOOD,x,.42,z,.31,.27,.76,10);for(const y of [.18,.64])k.cyl(DARK,x,y,z,.322,.322,.055,10);
  k.cyl(0x76b7bb,x,.81,z,.29,.29,.024,10);
}
function basket(k:Kit,x:number,z:number,full:boolean):void{
  k.cyl(LIGHT,x,.16,z,.27,.20,.27,10);k.cyl(DARK,x,.29,z,.278,.278,.055,10);
  if(full)for(let i=0;i<6;i++)k.ball(i%3===0?0xc95743:GREEN,x+Math.cos(i)*.14,.34+((i%2)*.06),z+Math.sin(i)*.14,.10,.095,.10);
}
function flowers(k:Kit,x:number,z:number,seed:number):void{
  for(let i=0;i<4;i++){const a=i*2.4+seed,rx=x+Math.cos(a)*.16,rz=z+Math.sin(a)*.13,h=.18+.06*(i%3);k.cyl(GREEN,rx,h/2,rz,.018,.02,h,5);k.ball(i%2?0xf0cb6e:0xdf8398,rx,h+.035,rz,.083,.06,.083)}
}
function lantern(k:Kit,x:number,z:number):void{
  k.box(DARK,x,.63,z,.09,1.26,.09);k.box(WOOD,x+.12,1.21,z,.3,.06,.07);
  k.box(DARK,x+.24,1.04,z,.19,.31,.19);k.box(0xf8cf87,x+.24,1.04,z,.145,.22,.207);
  k.box(DARK,x+.24,1.21,z,.24,.06,.24);k.box(DARK,x+.24,.87,z,.24,.06,.24);
}
function shelter(k:Kit,x:number,z:number):void{
  k.box(DARK,x,.075,z,2.65,.15,1.85);
  for(let j=0;j<7;j++)k.box(j%2?LIGHT:WOOD,x-1.13+j*.375,.16,z,.36,.05,1.8);
  for(const a of [-1,1])for(const b of [-1,1])k.box(DARK,x+a*1.18,1.08,z+b*.76,.13,1.96,.13);
  for(let j=0;j<8;j++)k.box(j%2?LIGHT:WOOD,x-1.18+j*.337,1.08,z-.78,.33,1.84,.1);
  for(const a of [-1,1])for(let j=0;j<4;j++)k.box(j%2?WOOD:LIGHT,x+a*1.18,1.03,z-.62+j*.32,.1,1.82,.31);
  for(const b of [-1,1])for(let j=0;j<8;j++)k.box(j%2?ROOF:0xb96b48,x-1.4+j*.4,2.27,z+b*.51,.405,.12,1.18,b*.34);
  k.box(DARK,x,2.55,z,2.95,.14,.15);
  k.box(DARK,x+.48,.83,z-.52,1.05,.12,.55);
  for(const a of [-1,1])k.box(WOOD,x+.48+a*.42,.47,z-.52,.10,.67,.1);
  for(const [dx,c] of [[-.87,IRON],[-.52,0xa3a4a0]]){k.cyl(LIGHT,x+dx,.79,z-.35,.035,.035,1.12,7,-.12,0,-.13);k.box(c,x+dx+.09,.25,z-.31,.25,.08,.18,-.34)}
  k.cyl(IRON,x+.44,1.02,z-.57,.15,.17,.27);k.cyl(IRON,x+.65,1.06,z-.43,.04,.06,.3,7,1,0,-.7);
}
function collider(x1:number,z1:number,x2:number,z2:number,padding=.13):AABB{
  return {minX:Math.min(x1,x2)-padding,maxX:Math.max(x1,x2)+padding,minZ:Math.min(z1,z2)-padding,maxZ:Math.max(z1,z2)+padding,floor:1};
}

export class GardenFieldDecor {
  public readonly group=new THREE.Group();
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
    const markerTex=makeCanvasTexture(256,112,(ctx,w,h)=>{ctx.fillStyle='#f4e0b3';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#9e7249';ctx.lineWidth=8;ctx.strokeRect(4,4,w-8,h-8);ctx.fillStyle='#375538';ctx.font='bold 33px system-ui';ctx.textAlign='center';ctx.fillText('PERLUAS',w/2,48);ctx.font='23px system-ui';ctx.fillText('KEBUN',w/2,85)});
    const markerBoard=new THREE.Mesh(new THREE.BoxGeometry(.86,.37,.065),new THREE.MeshStandardMaterial({map:markerTex,roughness:.9}));markerBoard.position.y=.7;
    const markerPost=new THREE.Mesh(new THREE.BoxGeometry(.09,.72,.09),new THREE.MeshStandardMaterial({color:WOOD,roughness:.9}));markerPost.position.set(0,.36,-.085);
    this.upgradeMarker.add(markerBoard,markerPost);this.group.add(this.upgradeMarker);
    for(let i=0;i<5;i++){const g=new THREE.Group(),boundary=new THREE.Group();this.group.add(g,boundary);this.levels.push(g);this.boundaries.push(boundary);this.fences.push([])}
    const base=new Kit(this.levels[0],this.mat);
    shelter(base,-10.0,2.85);barrel(base,-8.15,3.31);basket(base,-8.6,2.3,true);basket(base,-8.0,2.32,false);
    lantern(base,-6.27,1.98);for(const [x,z] of [[-11.75,2.1],[-11.5,3.9],[-6.12,3.62],[-7.8,4.02]])flowers(base,x,z,x);
    dirtPath(base,-2.5,3.18,-6.08,1.22,.92);dirtPath(base,-6.1,1.22,-9.15,1.22,.88);
    dirtPath(base,-5.58,1.30,-5.58,-4.35,.84);dirtPath(base,-10.25,-1.84,-5.6,-1.84,.77);
    // Timber frame and shallow terracotta awning above the garden sign.
    for (const y of [.82,1.48]) base.box(WOOD,-7.1,y,2.85,1.82,.061,.13);
    for (const x of [-7.97,-6.23]) base.box(WOOD,x,1.15,2.85,.065,.64,.13);
    for (const side of [-1,1]) base.box(ROOF,-7.1,1.56,2.85+side*.105,1.97,.064,.25,side*.42);
    base.box(0xd58955,-7.1,1.63,2.85,2,.065,.085);
    base.finish();
    const signTex=makeCanvasTexture(384,144,(ctx,w,h)=>{ctx.fillStyle='#f4e0b3';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#9e7249';ctx.lineWidth=8;ctx.strokeRect(4,4,w-8,h-8);ctx.fillStyle='#375538';ctx.textAlign='center';ctx.font='bold 36px system-ui';ctx.fillText('KEBUN KOSKITA',w/2,62);ctx.font='24px system-ui';ctx.fillText('Tanam • Rawat • Panen',w/2,105)});
    const board=new THREE.Mesh(new THREE.BoxGeometry(1.68,.63,.08),new THREE.MeshStandardMaterial({map:signTex,roughness:.9}));board.position.set(-7.1,1.15,2.85);this.levels[0].add(board);
    const posts=new Kit(this.levels[0],this.mat);for(const x of [-7.7,-6.5])posts.box(DARK,x,.63,2.755,.11,1.26,.11);posts.finish();
    const phase2=new Kit(this.levels[1],this.mat);dirtPath(phase2,-5.58,-1.84,3.67,-1.84,.77);phase2.finish();
    for(let i=0;i<5;i++){
      const boundary=new Kit(this.boundaries[i],this.mat);
      fence(boundary,LEFT,BACK_Z[i],RIGHT,BACK_Z[i]);boundary.finish();
      this.fences[i].push(collider(LEFT,BACK_Z[i],RIGHT,BACK_Z[i]));
      if(i<2)continue;
      const front=i===2?FRONT_Z:BACK_Z[i-1],back=BACK_Z[i],mid=(front+back)/2;
      const k=new Kit(this.levels[i],this.mat);

      dirtPath(k,-5.58,front,-5.58,back,.84);dirtPath(k,-10.25,mid,3.67,mid,.77);
      lantern(k,3.95,front-.8);for(let j=0;j<3;j++)flowers(k,-11.08,front-.9-j*1.3,j);
      if(i===4){barrel(k,-11.0,back+.7);basket(k,-10.62,back+.4,true)}
      k.finish();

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
      if(i===level-1)this.activeColliders.push(this.fences[i][0]);

    }
    this.activeColliders.push(collider(-11.32,1.92,-8.68,3.76),collider(-7.95,2.7,-6.25,2.98));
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
