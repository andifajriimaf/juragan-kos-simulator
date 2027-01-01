import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {RoomSku} from '../game/core/ownerRoomProducts.ts';
import {isReducedMotionActive} from '../ui/settings/motionPref.ts';

type Add=(geometry:THREE.BufferGeometry,color:number,x:number,y:number,z:number)=>void;
let checked=-1,reduce=false;
function reduced(time:number){
  if(time-checked>.5){checked=time;reduce=isReducedMotionActive()}
  return reduce;
}
const cream=0xffedc6, gold=0xf2b854, leaf=0x47966a, forest=0x236356, clay=0xc67551, teak=0x885235;
export function details(sku:RoomSku,add:Add){
  function ball(c:number,x:number,y:number,z:number,a:number,b:number,d:number,tilt=0){
    add(new THREE.SphereGeometry(1,12,6).scale(a,b,d).rotateZ(tilt),c,x,y,z);
  }
  function rod(c:number,x:number,y:number,z:number,r:number,h:number){
    add(new THREE.CylinderGeometry(r,r,h,r<.02?8:24),c,x,y,z);
  }
  function panel(c:number,x:number,y:number,z:number,a:number,b:number,d:number){
    add(new THREE.BoxGeometry(a,b,d),c,x,y,z);
  }
  switch(sku){
    case 'sheer':case 'bamboo':case 'floral':
      panel(teak,0,1.4,0,2.25,.05,.04);
      if(sku==='bamboo'){
        for(let i=0;i<20;i++)panel(i%2?0xc8915c:0xe4b474,0,1.34-i*.068,0,2.18,.061,.04);
        for(const s of [-1,1])panel(teak,s*.75,.7,.02,.02,1.4,.02);
      }else for(const s of [-1,1]){
        for(let i=0;i<9;i++)panel(i%2?cream:0xe8d4bb,s*(.48+i*.07),.7,i%2*.025,.071,1.38,.045);
        if(sku==='floral')for(let j=0;j<5;j++){
          const x=s*(.67+j%2*.22),y=.16+.27*j;
          for(let i=0;i<5;i++)panel(clay,x+.05*Math.cos(i*1.257),y+.05*Math.sin(i*1.257),.056,.057,.065,.01);
          panel(gold,x,y,.063,.054,.054,.01);
        }
      }
      break;
    case 'ceilingFan':
      rod(teak,0,.2,0,.028,.34);rod(gold,0,.04,0,.114,.08);
      for(let i=0;i<4;i++)add(new THREE.SphereGeometry(1,24,8).scale(.27,.014,.077)
        .translate(.3,.04,0).rotateY(i*Math.PI/2),teak,0,0,0);
      break;
    case 'chandelier':
      rod(gold,0,.36,0,.019,.5);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3,x=.27*Math.cos(a),z=.27*Math.sin(a);
        add(new THREE.BoxGeometry(.28,.023,.023).rotateY(-a),gold,x/2,.12,z/2);
        rod(gold,x,.13,z,.03,.11);ball(cream,x,.23,z,.081,.093,.081);
      }
      ball(cream,0,.09,0,.085,.09,.085);
      break;
    case 'aquarium':
      panel(0x76c8c4,0,.17,0,.45,.26,.21);
      for(const y of [.02,.31])panel(teak,0,y,0,.47,.04,.23);
      for(let i=0;i<9;i++)ball(i%2?cream:clay,-.19+i*.047,.054,.107,.023,.013,.008);
      for(const x of [-.18,.17])for(const s of [-1,1])ball(leaf,x,.106,.108,.014,.057,.006,s*.31);
      break;
    case 'teakClock':
      for(const [r,z,c] of [[.175,.02,teak],[.155,.045,cream]])
        add(new THREE.CylinderGeometry(r,r,.038,40).rotateX(Math.PI/2),c,0,.175,z);
      for(let i=0;i<12;i++)panel(teak,.134*Math.sin(i*Math.PI/6),.175+.134*Math.cos(i*Math.PI/6),.066,.011,.018,.003);
      panel(teak,.038,.175,.067,.076,.012,.004);
      break;
    case 'fruit':
      rod(cream,0,.015,0,.11,.03);
      for(let i=0;i<5;i++)ball([clay,leaf,gold][i%3],.058*Math.cos(i*1.26),.063,.058*Math.sin(i*1.26),.042,.046,.042);
      break;
    case 'coralLamp':
      rod(teak,0,.032,0,.09,.064);
      ball(0xff9882,0,.149,0,.081,.108,.081);
      rod(gold,0,.255,0,.022,.014);
      break;
    case 'monstera':case 'cactus':case 'bonsai':case 'bouquet':case 'ivy':case 'jadePot': {
      const hanging=sku==='ivy',base=hanging?.52:0;
      add(new THREE.CylinderGeometry(.13,.098,.17,24),sku==='jadePot'?forest:clay,0,base+.085,0);
      rod(cream,0,base+.16,0,.138,.026);
      if(hanging){
        rod(teak,0,.79,0,.014,.24);
        for(const s of [-1,1])for(let i=0;i<7;i++)ball(i%2?leaf:forest,s*.14,.61-i*.087,i%2*.06,.05,.075,.035,s*.45);
      }else if(sku==='cactus'){
        ball(leaf,0,.29,0,.068,.17,.068);
        for(const s of [-1,1])ball(forest,s*.086,.3,0,.035,.073,.036,-s*.4);
        ball(0xff9882,0,.46,0,.037,.032,.037);
      }else if(sku==='bonsai'){
        rod(teak,0,.31,0,.025,.33);
        for(const s of [-1,0,1])ball(s?forest:leaf,s*.136,s?.36:.5,0,.139,.09,.12);
      }else for(let i=0;i<7;i++){
        const a=i*.898,x=.135*Math.cos(a),z=.135*Math.sin(a),y=.35+i%3*.082;
        rod(leaf,x*.55,y/2+.08,z*.55,.009,y-.14);
        ball(i%2?forest:leaf,x,y,z,.094,.14,.055,-Math.cos(a)*.73);
        if(sku!=='monstera')ball(sku==='jadePot'?gold:i%2?cream:0xff9089,x,y+.108,z,.074,.062,.071);
      }
      break;
    }
  }
}

// Three calls these hooks only for meshes submitted to the current view.
export function visibleMotion(mesh:THREE.Mesh,apply:(time:number)=>void,rate=30){
  let last=-1;
  mesh.onBeforeRender=()=>{
    const t=performance.now()/1000;
    if(t-last<1/rate)return;
    last=t;
    if(reduced(t))return;
    apply(t);
    mesh.updateMatrixWorld(true);
  };
}

function goldfish(){
  const parts=[
    new THREE.SphereGeometry(1,16,9).scale(.042,.024,.0025),
    new THREE.SphereGeometry(1,10,6).scale(.013,.019,.002).translate(-.043,0,0),
    new THREE.SphereGeometry(1,8,5).scale(.004,.004,.001).translate(.023,.006,.002),
  ];
  parts.forEach((part,i)=>{
    const c=new THREE.Color([0xff9336,0xffc964,0x48261d][i]);
    const a=new THREE.BufferAttribute(new Float32Array(part.attributes.position.count*3),3);
    for(let j=0;j<a.count;j++)a.setXYZ(j,c.r,c.g,c.b);
    part.setAttribute('color',a);
  });
  const merged=mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  return merged;
}

// Moving details stay within the model bounds. Invisible meshes never invoke this callback.
export function animateDetail(sku:RoomSku,mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>){
  if(sku==='sheer'){mesh.material.transparent=true;mesh.material.opacity=.54;mesh.material.depthWrite=false}
  const clock=sku==='teakClock',fish=sku==='aquarium';
  const curtain=sku==='sheer'||sku==='floral'||sku==='linen';
  if(!clock&&!fish&&!curtain&&sku!=='ceilingFan')return;
  let target:THREE.Mesh=mesh;
  if(clock||fish){
    const geometry=clock?new THREE.BoxGeometry(.008,.123,.002).translate(0,.0615,0):
      goldfish();
    target=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:clock?0x964021:0xffffff,vertexColors:fish}));
    target.position.set(0,clock?.175:.18,clock?.064:.111);
    mesh.add(target);
  }
  visibleMotion(target,t=>{
    if(clock)target.rotation.z=-Math.floor(t)*Math.PI/30;
    else if(fish){
      target.position.x=Math.sin(t*.87)*.104;
      target.position.y=.18+Math.sin(t*1.74)*.029;
      target.scale.x=Math.tanh(9*Math.cos(t*.87));
    }
    else if(curtain)target.scale.x=.993+.007*Math.sin(t*1.7);
    else target.rotation.y=t*1.8;
  },clock?1:30);
}

// The retro fan GLB packs the cream rotor and fixed frame into one vertex-colored mesh.
// Find the blades once, before any player tint. Keep the frame and collision bounds fixed.
export function retroFan(model:THREE.Group){
  model.traverse(mesh=>{
    if(!(mesh instanceof THREE.Mesh)||mesh.material.name!=='fan_matte')return;
    const {position,normal,color}=mesh.geometry.attributes;
    if(!position||!normal||!color)return;
    const rotor:{i:number;x:number;y:number;nx:number;ny:number}[]=[];
    for(let i=0;i<position.count;i++){
      if(color.getX(i)<.8||position.getZ(i)<.098||position.getZ(i)>.132)continue;
      rotor.push({i,x:position.getX(i),y:position.getY(i)-1.11,nx:normal.getX(i),ny:normal.getY(i)});
    }
    if(!rotor.length)return;
    visibleMotion(mesh,t=>{
      const c=Math.cos(t*4),s=Math.sin(t*4);
      for(const {i,x,y,nx,ny} of rotor){
        position.setXY(i,c*x-s*y,1.11+s*x+c*y);
        normal.setXY(i,c*nx-s*ny,s*nx+c*ny);
      }
      position.needsUpdate=normal.needsUpdate=true;
    },24);
  });
}
