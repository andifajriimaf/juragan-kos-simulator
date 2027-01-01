import { readLayout,type Layout,type PieceId } from './ownerDecor.ts';
import { isOwnedId,OWNER_FURNITURE_LIMIT,readOwnerFurniture,type FurnitureSku } from './ownerFurniture.ts';
import type { HomeState,OwnerLife } from './ownerLife.ts';

export const suggestions:FurnitureSku[][]=[
  ['sofa','loungeSeat','ovalMat','coffeeTable','ambient'],
  ['bar','brewer','cups','cookies','coffeeRack'],
  ['island','corner','counter','stove','sink','spices'],
  ['closet','hanger','shoeBench','fullMirror'],
  ['tub','screenGlass','skinCare','bathMat','plant'],
  ['writingDesk','monitor','keys','pad','ergo','ambient'],
  ['swing','porchSeat','gardenLight','palm'],
  ['bed','queenBed','roundMat','nightstand','bedLight','snapshot'],
];
export function matches(id:FurnitureSku){
  return suggestions.find(s=>s.includes(id))?.filter(k=>k!==id).slice(0,4)??[];
}
export type Portrait={name:string;skin:number;hair:number;shirt:number;kind:'human'|'cat'|'dog'};
export interface StudioStyle {
  fabric?:Partial<Record<PieceId,number>>;
  photos?:Partial<Record<PieceId,Portrait>>;
}
export function readStyle(value:Record<string,unknown>):StudioStyle{
  const fabric:StudioStyle['fabric']={},photos:StudioStyle['photos']={};
  if(value.fabric&&typeof value.fabric==='object')for(const [id,n] of Object.entries(value.fabric).slice(-40)){
    if((id==='bed'||id==='sofa'||isOwnedId(id))&&Number.isInteger(n)&&n>=1&&n<=3)fabric[id]=n;
  }
  if(value.photos&&typeof value.photos==='object')for(const [id,p] of Object.entries(value.photos).slice(-30)){
    if(isOwnedId(id)&&p&&typeof p.name==='string'&&['human','cat','dog'].includes(p.kind)&&
      [p.skin,p.hair,p.shirt].every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffff))
      photos[id]={name:p.name.slice(0,24),skin:p.skin,hair:p.hair,shirt:p.shirt,kind:p.kind};
  }
  return {...(Object.keys(fabric).length?{fabric}:{}),...(Object.keys(photos).length?{photos}:{})};
}
export function readGroups(raw:unknown){
  if(!Array.isArray(raw))return [];
  return raw.slice(0,3).map(input=>readLayout(input)).filter(p=>{
    const ids=Object.keys(p);
    return ids.length>=2&&ids.length<=40&&ids.every(id=>!id.startsWith('partition-'));
  });
}
export function rank(life:OwnerLife){
  const points=life.awards.length+Number(!!life.wonWeek)+(life.gifts?.length??0);
  return {points,label:['Dekorator Pemula','Penata Ruang','Desainer Rumah','Master Interior'][Math.min(3,Math.floor(points/2))]};
}
export function designerPrize(wallet:HomeState,life:OwnerLife){
  if(life.trophy||rank(life).points<6)return false;
  const inventory=readOwnerFurniture(wallet.ownerFurniture);
  if(inventory.items.length>=OWNER_FURNITURE_LIMIT||inventory.nextId>999999999)return false;
  inventory.items.push({id:`owned-${inventory.nextId++}`,sku:'trophy'});
  wallet.ownerFurniture=inventory;
  life.trophy=true;
  return true;
}
export function groupPose(layout:Layout,group:ReadonlySet<PieceId>):Layout{
  return Object.fromEntries(Object.entries(layout).filter(([id])=>group.has(id as PieceId)));
}
