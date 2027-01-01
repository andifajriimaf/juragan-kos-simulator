import { OWNER_FURNITURE_CATALOG as products, readOwnerFurniture, OWNER_FURNITURE_LIMIT,
  buyOwnerFurniture, type FurnitureSku } from './ownerFurniture.ts';
import type { HomeLook, HomeState, OwnerLife } from './ownerLife.ts';
import type { Layout, PieceId } from './ownerDecor.ts';

export const finishes=['Asli','Kayu jati','Rotan','Beludru','Marmer','Linen'];
export const bulbs=['Asli','Madu','Putih','Mawar','Biru'];
export const glow=[0x935222,0xe98c22,0xfff4de,0xec7985,0x73acfc];
export function isLamp(id?:string){
  return !!id && ['ambient','gardenLight','desk_lamp','lantern','rattanLamp','wallLight','bedLight','pendant','candle','coralLamp','chandelier'].includes(id);
}
export function stylePatch(look:HomeLook,id:PieceId,copy:{tone:number;parts:number[];finish:number}){
  const colors={...look.colors},parts={...look.parts},materials={...look.materials};
  if(copy.tone)colors[id]=copy.tone;else delete colors[id];
  if(copy.parts.length)parts[id]=[...copy.parts];else delete parts[id];
  if(copy.finish)materials[id]=copy.finish;else delete materials[id];
  return {colors,parts,materials};
}
export const showcases:Record<string,FurnitureSku[]>={
  'Taman mini':['teaTable','bonsai','monstera','ivy'],
  'Pojok ngopi':['armchair','coffeeTable','fruit','bouquet'],
  'Malam hangat':['nightstand','bedLight','teakClock','floral'],
};
export const mystery: FurnitureSku[]=['bonsai','cactus','bouquet','fruit','figurine','candle'];
export const boxPrice=50000;
export function openBox(wallet:HomeState, random=Math.random){
  const sku=mystery[Math.floor(random()*mystery.length)];
  // Sell-back of the most valuable result must stay below the box price.
  const staged={...wallet,money:wallet.money-boxPrice+products[sku].price};
  const result=buyOwnerFurniture(staged,sku);
  if(!result.ok)return result;
  wallet.money-=boxPrice;
  wallet.ownerFurniture=staged.ownerFurniture;
  return {ok:true,name:result.name,amount:boxPrice} as const;
}
export type Gift='jadePot'|'coralLamp';
export function album(wallet:HomeState,layout:Layout,day:number){
  const inv=readOwnerFurniture(wallet.ownerFurniture);
  const owned=new Set(inv.items.map(p=>p.sku));
  const installed=new Set(inv.items.filter(p=>layout[p.id]).map(p=>p.sku));
  const collections=Object.entries(showcases).map(([name,items])=>({
    name,items,complete:items.every(id=>owned.has(id)),
  }));
  const request=collections[Math.floor((Math.max(1,day)-1)/7)%collections.length];
  return {owned,installed,collections,request,
    jadePot:collections.some(c=>c.complete),
    coralLamp:request.items.every(id=>installed.has(id))};
}
export function claimGift(wallet:HomeState,life:OwnerLife,layout:Layout,id:Gift,tenant:boolean){
  if(life.gifts?.includes(id)|| (id==='coralLamp'&&!tenant) || !album(wallet,layout,wallet.day??1)[id])return false;
  const inv=readOwnerFurniture(wallet.ownerFurniture);
  if(inv.items.length>=OWNER_FURNITURE_LIMIT || inv.nextId>999999999)return false;
  inv.items.push({id:`owned-${inv.nextId++}`,sku:id});
  wallet.ownerFurniture=inv;
  life.gifts=[...life.gifts??[],id];
  return true;
}
