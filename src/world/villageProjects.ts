import * as THREE from 'three';
import { NEAR_CURB_Z, FAR_CURB_Z } from '../game/core/streetLayout.ts';
import { PIER_WEST, PIER_EAST, PIER_DECK_NORTH, PIER_DECK_SOUTH } from '../game/sideZone/pierLayout.ts';
import { DOCK_DECK_Y } from '../game/sideZone/gardenAnimState.ts';
import { KOS_SIDE_LAMP_XS, KOS_SIDE_LAMP_Z } from './streetLamps.ts';

type Area = 'kos' | 'market' | 'left_lot';
type Point = [number,number,number];
const palette = [0xd95445, 0xffdb80, 0x349688, 0xfff0cb];
const built = new WeakMap<THREE.Scene, ReturnType<typeof buildTrim>>();

// All flat details share one buffer. Progress only changes the visible range.
function buildTrim(area: Area) {
  const positions: number[] = [], colors: number[] = [], counts = [0];
  const tint = new THREE.Color();
  function tri(color:number, a:Point,b:Point,c:Point) {
    positions.push(...a,...b,...c);
    tint.setHex(color);
    for(let i=0;i<3;i++) colors.push(tint.r,tint.g,tint.b);
  }
  function quad(color:number,a:Point,b:Point,c:Point,d:Point) {
    tri(color,a,b,c); tri(color,a,c,d);
  }
  function diamond(x:number,y:number,z:number,dx:number,dz:number,color:number) {
    quad(color,[x-dx,y,z],[x,y,z-dz],[x+dx,y,z],[x,y,z+dz]);
  }
  if (area === 'kos') {
    for (const [z,dir] of [[NEAR_CURB_Z,1],[FAR_CURB_Z,-1]]) {
      const edge = z+dir*.57;
      for (const side of [-1,1]) {
        const from = side*1.65, to = side*32;
        quad(0xffdf99,[from,.031,edge],[to,.031,edge],[to,.031,edge+dir*.09],[from,.031,edge+dir*.09]);
      }
      for (let i=-23;i<=23;i++) {
        diamond(i*.9,.127,z-dir*.47,.38,.21,i%2 ? 0xac6950 : 0xffdfa2);
      }
    }
    counts.push(positions.length/3);
    const poles = KOS_SIDE_LAMP_XS.slice(1,-1);
    for (const x of poles) {
      const z=KOS_SIDE_LAMP_Z+.11;
      for (const dir of [-1,1]) {
        const inner=x+dir*.09, outer=x+dir*.47;
        quad(0x805435,[x,3.83,z],[outer,3.83,z],[outer,3.89,z],[x,3.89,z]);
        quad(dir>0?0xd95445:0x238677,[inner,3.83,z],[outer,3.83,z],[outer,3.13,z],[inner,3.13,z]);
        tri(0xffdb80,[inner,3.13,z],[outer,3.13,z],[(inner+outer)/2,2.91,z]);
        tri(0xfff0cb,[inner,3.83,z+.005],[outer,3.83,z+.005],[(inner+outer)/2,3.56,z+.005]);
      }
    }
    counts.push(positions.length/3,positions.length/3,positions.length/3);
    for(let i=1;i<poles.length;i++) {
      const point = (t:number):Point => [poles[i-1]+(poles[i]-poles[i-1])*t,4.38-1.92*t*(1-t),KOS_SIDE_LAMP_Z+.16];
      for(let n=0;n<20;n++) {
        const mid=point((n+.5)/20);
        mid[1]-=.43;
        tri(palette[n%4],point((n+.12)/20),point((n+.88)/20),mid);
      }
    }
    counts.push(positions.length/3);
  } else if (area === 'market') {
    // Outside the sign and the vehicle lane, tied to the west gate posts.
    for (const [a,b] of [[4.4,7.8],[14.7,17.9]]) {
      const point = (t:number):Point => [-21.36,3.09-1.55*t*(1-t),a+(b-a)*t];
      for(let i=0;i<8;i++) {
        const left=point(i/8),right=point((i+1)/8),tip=point((i+.5)/8);
        quad(0x754b39,left,right,[right[0],right[1]-.028,right[2]],[left[0],left[1]-.028,left[2]]);
        tip[1]-=.38;
        tri(palette[i%4],left,right,tip);
      }
    }
  } else {
    for(const x of [PIER_WEST+.31,PIER_EAST-.31]) {
      for(let i=0;PIER_DECK_NORTH+.4+i*.65<PIER_DECK_SOUTH-.2;i++) {
        diamond(x,DOCK_DECK_Y+.008,PIER_DECK_NORTH+.4+i*.65,.105,.264,i%2 ? 0x248997 : 0xffcc68);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh.name='rt04-projects-'+area;
  mesh.userData.noOcclusion=true;
  return {mesh,counts};
}

export function syncVillageTrim(scene:THREE.Scene, area:Area, stage:number) {
  const show = stage >= (area==='market' ? 3 : area==='left_lot' ? 4 : 1);
  let batch=built.get(scene);
  if (!batch) {
    if (!show) return;
    batch=buildTrim(area);
    built.set(scene,batch);
    scene.add(batch.mesh);
  }
  batch.mesh.visible=show;
  if(area==='kos') batch.mesh.geometry.setDrawRange(0,batch.counts[stage] ?? 0);
}
