import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RoomSku } from '../game/core/ownerRoomProducts.ts';

// Normalised by roomProductModel to the catalogue footprint, baked into one mesh.
export function studioParts(id:RoomSku,add:(g:T.BufferGeometry,c:number,x:number,y:number,z:number)=>void){
  const oak=0xc68a53,wood=0x784931,cream=0xffedd0,sage=0x82a889,pine=0x345f56,
    gold=0xefbc63,rose=0xdf8773,ink=0x323a42,glass=0xaedcd8;
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>
    add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z);
  const disc=(c:number,x:number,y:number,z:number,r:number,h:number)=>
    add(new T.CylinderGeometry(r,r,h,24),c,x,y,z);
  const ball=(c:number,x:number,y:number,z:number,r:number)=>
    add(new T.SphereGeometry(r,14,8),c,x,y,z);
  const sides=[-1,1];
  switch(id){
    case 'bar':case 'island':case 'corner':
      box(wood,0,.05,0,.86,.1,.7);
      box(id==='corner'?oak:pine,0,.49,0,.9,.84,.76,.03);
      for(const s of sides){
        box(id==='island'?sage:oak,s*.22,.49,.39,.416,.76,.04,.02);
        box(gold,s*.057,.6,.43,.02,.18,.03);
        if(id==='corner')box(wood,-.455,.49,s*.18,.02,.72,.016);
      }
      box(id==='bar'?wood:cream,0,.94,0,1,.12,1,.04);
      break;
    case 'closet':case 'hanger':case 'shoeBench':
      box(oak,0,.05,0,1,.1,.96,.025);
      for(const s of sides)box(wood,s*.47,.5,0,.06,.94,id==='hanger'?.08:.9);
      if(id!=='hanger')box(id==='closet'?oak:sage,0,.95,0,1,.1,1,.035);
      if(id==='closet')box(wood,0,.48,-.43,.94,.92,.05);
      if(id==='shoeBench'){
        box(oak,0,.49,0,.91,.05,.96);
        for(const y of [.24,.63])for(const x of [-.3,-.14,.14,.3])box(x<0?cream:wood,x,y,0,.14,.2,.68,.06);
      }else{
        box(gold,0,.86,0,.96,.027,.038);
        for(let i=0;i<5;i++){
          const x=(i-2)*.172,c=[sage,cream,rose,gold,pine][i];
          box(gold,x,.8,0,.02,.14,.025);
          box(c,x,.72,0,.142,.11,.77,.046);
          box(c,x,.49,0,.117,.48,.56,.035);
        }
      }
      break;
    case 'screenGlass':case 'fullMirror':case 'snapshot':
      box(id==='snapshot'?cream:glass,0,.5,0,1,1,.04,.019);
      for(const s of sides){
        box(wood,s*.48,.5,.01,.045,1,.08);
        box(id==='screenGlass'?gold:wood,0,.5+s*.478,.01,1,.044,.08);
      }
      if(id==='snapshot'){
        ball(oak,0,.62,.045,.193);
        box(sage,0,.248,.044,.58,.31,.08,.04);
        for(const s of sides)ball(ink,s*.068,.625,.222,.021);
      }else for(const x of [-.19,.03])add(new T.BoxGeometry(.05,.54,.016).rotateZ(-.43),cream,x,.53,.022);
      break;
    case 'tub':
      box(cream,0,.35,0,1,.7,.8,.16);
      box(0x80c9c7,0,.68,0,.88,.08,.66,.039);
      for(const s of sides){
        box(cream,0,.69,s*.35,1,.14,.1,.045);
        box(cream,s*.45,.69,0,.1,.14,.65,.045);
      }
      disc(gold,-.43,.83,0,.023,.27);box(gold,-.37,.95,0,.16,.055,.05,.019);
      break;
    case 'ergo':case 'porchSeat':case 'swing':
      if(id==='swing'){
        for(const s of sides){
          box(wood,.48*s,.5,0,.04,1,.09);box(wood,.48*s,.035,0,.04,.07,1);
          box(oak,.38*s,.61,0,.019,.76,.034);
        }
        box(wood,0,.97,0,1,.06,.11,.02);
      }else if(id==='ergo'){
        disc(ink,0,.18,0,.076,.36);
        for(let i=0;i<5;i++)add(new T.BoxGeometry(.44,.056,.068).translate(.19,0,0).rotateY(i*1.257),ink,0,.04,0);
      }else for(const x of sides)for(const z of sides)box(wood,x*.33,.17,z*.31,.06,.34,.07);
      box(sage,0,.36,0,.82,.14,.83,.06);
      box(id==='ergo'?pine:oak,0,.6,-.37,.79,.52,.13,.056);
      box(cream,0,.58,-.27,.68,.38,.15,.07);
      for(const s of sides)box(wood,.385*s,.46,0,.065,.19,.76,.027);
      break;
    case 'keys':case 'pad':
      box(id==='pad'?pine:cream,0,.03,0,1,.06,.45,.028);
      if(id==='keys')for(let i=0;i<12;i++)for(let j=0;j<4;j++)
        box(j===3?sage:i===0?rose:oak,i*.08-.44,.071,j*.1-.15,.068,.034,.083);
      else box(gold,.36,.062,.14,.15,.006,.02);
      break;
    case 'monitor':
      box(ink,0,.03,0,.45,.06,.35,.023);box(ink,0,.15,0,.09,.24,.07);
      box(ink,0,.48,0,1,.57,.07,.03);box(pine,0,.48,.036,.94,.51,.015);
      for(let i=0;i<7;i++)box(sage,-.39+.12*i,.31,.049,.119,.06+.06*Math.sin(i),.008);
      ball(gold,.23,.6,.047,.064);
      break;
    case 'ambient':case 'gardenLight':
      box(wood,0,.065,0,1,.13,1,.055);
      box(gold,0,.51,0,.82,.78,.8,.12);
      if(id==='gardenLight'){
        for(const x of sides)for(const z of sides)box(pine,.43*x,.5,.43*z,.07,.8,.07);
        box(pine,0,.92,0,1,.12,1,.04);
      }
      break;
    case 'brewer':
      box(pine,0,.5,-.23,.92,.98,.48,.075);box(sage,0,.8,0,1,.42,.96,.064);
      box(ink,0,.06,0,1,.12,1,.05);
      disc(gold,0,.55,.23,.097,.16);disc(cream,0,.256,.23,.143,.25);
      for(const s of sides)ball(cream,s*.3,.79,.48,.068);
      break;
    case 'coffeeRack':case 'spices':case 'skinCare':
      box(wood,0,.05,0,1,.1,.48);
      for(const s of sides)box(oak,s*.48,.49,0,.04,.97,.46);
      box(wood,0,.95,0,1,.1,.48);
      for(let i=0;i<4;i++){
        const h=.46+.127*(i%2),x=i*.218-.33;
        disc([cream,rose,sage,pine][i],x,.1+h/2,0,.092,h);
        disc(id==='skinCare'?cream:gold,x,h+.153,0,.076,.095);
      }
      break;
    case 'cups':
      for(const s of sides){
        disc(sage,.26*s,.02,0,.231,.04);
        disc(cream,.26*s,.22,0,.163,.37);disc(wood,.26*s,.405,0,.143,.01);
        add(new T.TorusGeometry(.096,.022,6,18),cream,s*.423,.24,0);
      }
      break;
    case 'cookies':
      disc(cream,0,.4,0,.39,.8);disc(wood,0,.85,0,.408,.103);
      ball(gold,0,.926,0,.075);
      for(let i=0;i<3;i++)disc(oak,0,.25+i*.14,0,.397,.093);
      break;
    case 'roundMat':case 'ovalMat':case 'squareMat':
      for(let i=0;i<6;i++){
        const k=1-i*.085,c=[wood,cream,rose,cream,pine,sage][i];
        if(id==='squareMat')box(c,0,i*.002,0,k,.004,k);
        else add(new T.CylinderGeometry(k/2,k/2,.004,48),c,0,i*.002,0);
      }
      for(let i=0;i<12;i++)add(new T.BoxGeometry(.053,.003,.053).rotateY(Math.PI/4)
        .translate(0,.014,.212).rotateY(i*Math.PI/6),cream,0,0,0);
      break;
    case 'trophy':
      box(wood,0,.105,0,.69,.21,.58,.056);disc(gold,0,.35,0,.075,.36);
      add(new T.CylinderGeometry(.34,.13,.43,32),gold,0,.72,0);
      for(const s of sides)add(new T.TorusGeometry(.15,.023,7,22),gold,.298*s,.74,0);
      break;
  }
}
