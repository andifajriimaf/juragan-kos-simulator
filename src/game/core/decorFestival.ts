import type { Layout, Placement } from './ownerDecor.ts';
import { OWNER_FURNITURE_CATALOG as products, OWNER_FURNITURE_LIMIT, readOwnerFurniture,
  type FurnitureSku, type OwnerFurnitureInventory } from './ownerFurniture.ts';
import type { HomeState, OwnerLife, roomStats } from './ownerLife.ts';

export const kits: Partial<Record<string,FurnitureSku[]>> = {
  Dapur:['counter','sink','stove'],
  'Kamar mandi':['shower','bathMat','towels'],
  'Kamar Tidur':['bed','nightstand','bedLight'],
  'Ruang Tamu':['armchair','coffeeTable','plant'],
  'Ruang Makan':['diningTable','chair','vase'],
  'Ruang Kerja':['writingDesk','chair','laptop'],
};
// Keep familiar search terms available when a display label changes.
const synonyms:Partial<Record<FurnitureSku,string>>={
  counter:'lemari bawah dapur kabinet dapur',overhead:'kabinet gantung',island:'pulau dapur kitchen island',
  tub:'bathtub bak mandi',ambient:'lampu ambient',skinCare:'rak skincare',pad:'mousepad alas tetikus',
  fullMirror:'cermin badan',cookies:'toples kue',hanger:'gantungan baju',loungeSeat:'sofa sambung',
  monitor:'komputer pc gaming',championSeat:'puf juara',fan:'kipas angin',sheer:'gorden tipis',
  bamboo:'krai bambu',roundMat:'karpet bulat',cactus:'kaktus susu',shoeBench:'bangku sepatu',
};
export function matchesProduct(sku:FurnitureSku, query:string, ceiling:number) {
  const {name,price}=products[sku];
  if (price > ceiling) return false;
  const term = query.trim().toLowerCase();
  if (name.toLowerCase().includes(term)) return true;
  return synonyms[sku]?.includes(term)??false;
}

// Reward related pieces close together, once per corner, regardless of duplicates.
export function cozyCorners(layout:Layout, inventory?:OwnerFurnitureInventory) {
  const placed = (ids:string[]): Placement[] => {
    const positions:Placement[]=[];
    for(const [id,p] of Object.entries(layout)) if(p && ids.includes(id)) positions.push(p);
    for(const item of inventory?.items??[]) {
      const p=layout[item.id];
      if(p && ids.includes(item.sku)) positions.push(p);
    }
    return positions;
  };
  const near=(left:string[],right:string[],radius:number)=>{
    const others=placed(right);
    return placed(left).some(a=>others.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<=radius));
  };
  const names:string[]=[];
  if(near(['sofa','armchair','loungeSeat'],['coffee','teaTable','coffeeTable'],1.8)) names.push('Ruang santai');
  if(near(['writingDesk','desk'],['chair','championSeat'],1.2)) names.push('Meja kerja');
  if(near(['dining','diningTable'],['bench','chair','leftSeat','rightSeat'],1.5)) names.push('Meja makan');
  if(near(['bed','queenBed'],['nightstand'],1.6)) names.push('Sudut tidur');
  return names;
}

type Stats=ReturnType<typeof roomStats>;
export function contest(day:number, stats:Stats) {
  const week=Math.floor((Math.max(1,day)-1)/7)+1;
  const themes=[
    ['Rumah asri',stats.green],['Cahaya hangat',stats.cozy],
    ['Sudut baca',stats.reading],['Warna pilihan',stats.painted],
  ] as const;
  const [theme,match]=themes[(week-1)%themes.length];
  const points=Math.min(100,stats.score+(match?20:0));
  const rivals=[55+week%4*4,43+week%3*5];
  const rank=1+rivals.filter(n=>n>=points).length;
  return {week,theme,match,points,rivals,rank};
}
export function prizeStatus(wallet:HomeState,life:OwnerLife,result:ReturnType<typeof contest>) {
  if((life.wonWeek??0)>=result.week) return '✓ Hadiah sudah diterima';
  if(result.rank!==1) return 'Kalahkan skor warga';
  const inv=readOwnerFurniture(wallet.ownerFurniture);
  if(inv.items.length>=OWNER_FURNITURE_LIMIT || inv.nextId>999999999) return 'Kosongkan satu slot gudang';
  return '';
}
// Called only after editor validation. Never spawn a prize directly in a walkway.
export function awardContest(wallet:HomeState,life:OwnerLife,stats:Stats) {
  const result=contest(wallet.day??1,stats);
  if(prizeStatus(wallet,life,result)) return false;
  const inv=readOwnerFurniture(wallet.ownerFurniture);
  inv.items.push({id:`owned-${inv.nextId++}`,sku:'championSeat'});
  wallet.ownerFurniture=inv;
  life.wonWeek=result.week;
  return true;
}
