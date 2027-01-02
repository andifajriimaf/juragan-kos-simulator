import { studioParts } from './studioParts';
import { details,animateDetail } from './decorDetails';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roomProducts, type RoomSku } from '../game/core/ownerRoomProducts.ts';

const teak=0x945937, oak=0xd0945f, straw=0xe9bf84, ivory=0xfff1d5, clay=0xcc7353,
  sage=0x8ea98b, deep=0x40695e, brass=0xe6b361, porcelain=0xfff9ed, water=0x9bcac7,
  ink=0x364347, shadow=0x5f4235, blush=0xe69d88;

// Build only installed furniture. Bake the local transforms and palette once,
// retaining one opaque mesh per piece for picking, tinting and disposal.
export function roomProductModel(sku:RoomSku) {
  const parts:THREE.BufferGeometry[]=[];
  const {width:w,height:h,depth:d,mount}=roomProducts[sku];
  function add(raw:THREE.BufferGeometry,tint:number,x:number,y:number,z:number) {
    const g=raw.index ? raw.toNonIndexed() : raw;
    if(raw!==g) raw.dispose();
    g.translate(x,y,z);
    g.deleteAttribute('uv');
    const c=new THREE.Color(tint);
    const colors=new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,c.r,c.g,c.b);
    g.setAttribute('color',colors);
    parts.push(g);
  }
  function box(color:number,x:number,y:number,z:number,a:number,b:number,c:number,r=0) {
    add(r ? new RoundedBoxGeometry(a,b,c,1,r) : new THREE.BoxGeometry(a,b,c),color,x,y,z);
  }
  function oval(color:number,x:number,y:number,z:number,a:number,b:number,c:number) {
    add(new THREE.SphereGeometry(1,18,10).scale(a/2,b/2,c/2),color,x,y,z);
  }
  function disk(color:number,x:number,y:number,z:number,r:number,height:number) {
    add(new THREE.CylinderGeometry(r,r,height,24),color,x,y,z);
  }
  function legs(y:number) {
    for(const i of [-1,1]) for(const j of [-1,1])
      box(teak,i*(w/2-.08),y/2,j*(d/2-.08),.065,y,.065);
  }
  function tap(y:number,z:number) {
    disk(brass,0,y+.14,z,.019,.28);
    box(brass,0,y+.28,z+.078,.04,.04,.194,.016);
    disk(brass,0,y+.25,z+.156,.02,.06);
  }
  function cabinet(y:number) {
    box(shadow,0,.045,0,w-.09,.09,d-.09);
    box(oak,0,(y+.03)/2,-.02,w-.025,y-.13,d-.05,.025);
    for(const s of [-1,1]) {
      box(sage,s*w*.24,(y+.03)/2,d/2-.04,w*.46,y-.18,.04,.016);
      box(brass,s*.055,y-.2,d/2-.012,.02,.11,.024,.007);
    }
    box(ivory,0,y-.03,0,w,.06,d,.018);
  }
  function ray(color:number,angle:number,radius:number,length:number,y:number) {
    add(new THREE.BoxGeometry(length,.002,.022).rotateY(-angle),color,
      Math.cos(angle)*radius,y,Math.sin(angle)*radius);
  }
  switch(sku) {
    default: studioParts(sku,add);details(sku,add);break;
    case 'championSeat':
      disk(teak,0,.04,0,.25,.08);
      disk(deep,0,.21,0,.285,.31);
      disk(brass,0,.31,0,.29,.024);
      oval(sage,0,.355,0,.6,.18,.6);
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4;
        add(new THREE.SphereGeometry(1,12,6).scale(.063,.012,.027).rotateY(-angle),
          brass,.09*Math.cos(angle),.438,.09*Math.sin(angle));
      }
      disk(ivory,0,.445,0,.03,.01);
      break;
    case 'ketupatMat':case 'pineMat':
    case 'crescentMat':
    case 'fireworkMat': {
      const bg=sku==='pineMat'?0x923c43:sku==='fireworkMat'?0x38486e:deep;
      box(brass,0,.007,0,w,.014,d,.007);
      box(bg,0,.015,0,w-.05,.004,d-.05);
      for(const side of [-1,1]) for(let j=-3;j<=3;j++)
        add(new THREE.BoxGeometry(.048,.003,.048).rotateY(Math.PI/4),j%2?ivory:brass,side*.53,.019,j*.1);
      if(sku==='ketupatMat'){
        for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
          add(new THREE.BoxGeometry(.085,.003,.085).rotateY(Math.PI/4),(i+j)%2?brass:0xb9dc88,(i-j)*.062,.02,(i+j)*.062);
        for(const sign of [-1,1])add(new THREE.BoxGeometry(.04,.003,.095).rotateY(sign*.45),ivory,sign*.04,.02,.335);
      }else if(sku==='pineMat'){
        for(let i=0;i<7;i++)box(i%2?0x63a782:deep,0,.02,-.18+i*.064,.08+.07*i,.003,.065);
        box(brass,0,.02,.27,.06,.004,.09);
        for(let i=0;i<3;i++)add(new THREE.BoxGeometry(.03,.002,.13).rotateY(i*Math.PI/3),brass,0,.021,-.265);
        for(let i=0;i<6;i++)disk(ivory,(i%2?1:-1)*(.025+.022*i),.023,-.12+i*.06,.016,.002);
      }else if(sku==='crescentMat'){
        disk(brass,-.055,.019,0,.25,.003);
        disk(bg,.018,.022,-.045,.226,.003);
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4;
          add(new THREE.BoxGeometry(.074,.002,.024).rotateY(-a),ivory,.197+.04*Math.cos(a),.022,.04*Math.sin(a));
        }
      } else {
        disk(brass,0,.019,0,.054,.003);
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8;
          ray(i%2?blush:ivory,a,.154,i%2?.12:.18,.019);
          ray(brass,a,i%2?.26:.31,.036,.019);
        }
      }
      break;
    }
    case 'linen':
      box(teak,0,1.42,0,w,.045,.045,.018);
      for(const side of [-1,1]) for(let i=0;i<7;i++)
        box(i%2?straw:ivory,side*(.49+i*.094),.7,.04,.115,1.4,.09,.036);
      break;
    case 'overhead':
      box(oak,0,.28,0,w,h,d-.04,.025);
      for(const side of [-1,1]) {
        box(sage,side*.196,.28,.145,.38,.53,.04,.017);
        box(brass,side*.043,.12,.18,.028,.08,.025,.009);
      }
      break;
    case 'bathMat':
      box(sage,0,.008,0,w,.016,d,.008);
      for(let i=-2;i<=2;i++) box(ivory,i*.13,.018,0,.032,.005,.38);
      break;
    case 'vase':
      oval(clay,0,.085,0,.16,.17,.16);
      disk(straw,0,.16,0,.044,.065);
      for(let i=-1;i<=1;i++){
        disk(deep,i*.024,.225,0,.004,.11);
        oval(ivory,i*.049,.28-.02*Math.abs(i),0,.07,.066,.07);
      }
      break;
    case 'figurine':
      oval(straw,0,.07,0,.14,.14,.12);
      oval(ivory,0,.14,0,.15,.115,.115);
      for(const s of [-1,1]){
        add(new THREE.ConeGeometry(.033,.068,8),straw,s*.05,.19,0);
        disk(ink,s*.029,.15,.054,.008,.016);
      }
      box(blush,0,.136,.059,.016,.01,.008);
      break;
    case 'palm':
      disk(oak,0,.195,0,.19,.39);
      for(let i=0;i<4;i++)disk(straw,0,.08+i*.094,0,.198,.024);
      for(let i=-2;i<=2;i++){
        const x=i*.115, z=Math.sin(i*2)*.166,y=1.1-.12*Math.abs(i);
        disk(deep,x*.54,y/2,z*.54,.012,y);
        add(new THREE.SphereGeometry(1,10,7).scale(.11,.34,.09).rotateZ(-i*.32),i%2?sage:deep,x,y,z);
      }
      break;
    case 'candle':
      disk(ivory,0,.064,0,.056,.128);
      oval(brass,0,.15,0,.022,.05,.022);
      break;
    case 'pendant':
      disk(teak,0,.54,0,.012,.4);
      add(new THREE.CylinderGeometry(.108,.233,.26,20),straw,0,.2,0);
      for(let i=0;i<3;i++)disk(oak,0,.116+i*.075,0,.218-i*.036,.016);
      oval(ivory,0,.065,0,.134,.13,.134);
      break;
    case 'wallLight':
    case 'bedLight':
      if(sku==='wallLight')box(teak,0,.16,-.09,.14,.32,.04,.02);
      disk(brass,0,.024,0,.09,.048);
      disk(teak,0,.095,0,.018,.15);
      oval(ivory,0,.182,0,.19,.17,.17);
      break;
    case 'shower':
      box(ivory,0,.045,0,w,.09,d,.04);
      box(sage,0,1.08,-.414,w,2.04,.072,.032);
      for(let i=0;i<5;i++) box(0xb9c9ac,0,.34+i*.35,-.376,.89,.009,.005);
      disk(brass,0,1.42,-.34,.021,1.26);
      box(brass,0,2.04,-.19,.046,.045,.34,.02);
      disk(teak,0,1.997,-.035,.15,.05);
      disk(brass,0,1.965,-.035,.14,.018);
      box(teak,0,.81,-.317,.29,.065,.08,.025);
      box(straw,-.28,1.17,-.29,.26,.042,.17,.01);
      for(const s of [-1,1]) disk(s===1?clay:ivory,-.28+s*.052,1.27,-.29,.038,.16);
      disk(ink,0,.093,.26,.048,.006);
      break;
    case 'toilet':
      box(porcelain,0,.49,-.25,.44,.6,.2,.055);
      box(ivory,0,.78,-.25,.46,.045,.2,.018);
      disk(brass,0,.805,-.24,.038,.01);
      box(porcelain,0,.163,.015,.285,.326,.42,.075);
      oval(porcelain,0,.315,.065,.455,.28,.57);
      box(oak,0,.444,.08,.43,.05,.53,.025);
      box(ivory,0,.478,.08,.43,.04,.53,.02);
      break;
    case 'washbasin':
      cabinet(.73);
      oval(porcelain,0,.793,.055,.56,.18,.38);
      oval(water,0,.855,.055,.45,.07,.29);
      tap(.73,-.188);
      break;
    case 'towels':
      for(const s of [-1,1]) box(teak,s*.236,.54,.04,.045,.05,.08,.012);
      box(brass,0,.54,.078,.56,.031,.032,.014);
      for(const s of [-1,1]) {
        const base=s===1?.09:0;
        box(s===1?blush:sage,s*.103,.29+base/2,.078,.19,.58-base,.062,.03);
        box(ivory,s*.103,base+.063,.109,.18,.021,.002);
      }
      break;
    case 'counter': cabinet(.87); break;
    case 'refrigerator':
      box(ink,0,.07,0,.72,.14,.55);
      box(deep,0,.9,-.05,.8,1.72,.54,.065);
      for(const [y,size] of [[.618,1.09],[1.465,.56]]) {
        box(0xa6c6ad,0,y,.248,.78,size,.105,.05);
        box(brass,-.29,y+.025,.305,.038,.3,.03,.015);
      }
      box(ivory,.15,1.41,.304,.21,.24,.008);
      box(clay,.15,1.514,.313,.053,.033,.014,.006);
      break;
    case 'loungeSeat':
      legs(.17);
      box(deep,0,.245,0,.9,.215,.81,.068);
      box(sage,0,.39,.08,.9,.16,.68,.078);
      box(sage,0,.61,-.29,.9,.6,.26,.115);
      box(ivory,0,.625,-.122,.61,.292,.16,.077);
      box(blush,0,.635,-.033,.37,.225,.084,.04);
      break;
    case 'consoleTV':
      cabinet(.43);
      box(ink,0,.445,0,.46,.03,.23,.014);
      box(ink,0,.53,0,.105,.15,.048);
      box(ink,0,.85,0,1.18,.68,.07,.034);
      box(0x283e49,0,.85,.036,1.122,.616,.005);
      box(brass,0,.527,.038,.035,.008,.004);
      break;
    case 'teaTable':
      legs(.4);
      box(straw,0,.122,0,.92,.035,.46,.015);
      for(let i=-5;i<=5;i++) box(oak,i*.076,.143,0,.024,.009,.42);
      box(oak,0,.42,0,1,.08,.54,.04);
      break;
    case 'queenBed':
      legs(.18);
      box(teak,0,.237,0,w,.235,d,.055);
      box(oak,0,.603,-.99,w,.794,.12,.06);
      box(straw,0,.718,-.927,1.55,.4,.06,.03);
      box(ivory,0,.428,.05,1.62,.21,1.99,.09);
      box(sage,0,.533,.376,1.64,.09,1.335,.044);
      box(deep,0,.585,.755,1.64,.04,.32,.018);
      for(const s of [-1,1]) box(porcelain,s*.39,.591,-.645,.68,.15,.4,.073);
      break;
    case 'dresser':
      legs(.64);
      box(oak,0,.71,0,w,.17,d,.03);
      oval(teak,0,1.185,-.18,.69,.79,.082);
      oval(0xbad9d8,0,1.185,-.151,.615,.717,.083);
      for(const s of [-1,1]) {
        box(ivory,s*.224,.704,.219,.425,.106,.032,.014);
        box(brass,s*.224,.704,.236,.046,.028,.008);
        disk(s===1?clay:sage,s*.344,.86,.086,.044,.12);
      }
      break;
    case 'miniPot':
      disk(clay,0,.054,0,.067,.108);
      disk(straw,0,.103,0,.077,.024);
      for(let i=0;i<5;i++) oval(i%2?sage:deep,.045*Math.cos(i*1.26),.15,.045*Math.sin(i*1.26),.062,.1,.062);
      oval(sage,0,.171,0,.056,.118,.056);
      break;
    case 'journals':
      for(let i=0;i<3;i++) {
        box([sage,blush,teak][i],0,.02+i*.04,0,w,.04,d,.008);
        box(ivory,.005,.02+i*.04,.004,w-.01,.024,d-.008);
      }
      break;
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts) part.dispose();
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox;
  if(bounds) {
    const size=bounds.getSize(new THREE.Vector3());
    geometry.translate(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,mount==='wall'?-bounds.min.z:-(bounds.min.z+bounds.max.z)/2);
    geometry.scale(w/size.x,h/size.y,d/size.z);
  }
  const root=new THREE.Group();
  root.userData.ownMaterials=true;
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78}));
  if(sku==='screenGlass'){mesh.material.transparent=true;mesh.material.opacity=.58;mesh.material.depthWrite=false;}
  if(['ambient','gardenLight','chandelier','coralLamp','pendant','wallLight','bedLight','candle'].includes(sku)){
    mesh.material.name='owner-lamp';
    mesh.material.emissive.setHex(0x935222);
    mesh.material.emissiveIntensity=.82;
  }
  animateDetail(sku,mesh);
  mesh.receiveShadow=true;
  root.add(mesh);
  return root;
}
