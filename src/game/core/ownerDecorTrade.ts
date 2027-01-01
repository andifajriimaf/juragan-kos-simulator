import { accessError, halfDepth, halfWidth, placementError, type Item, type Layout } from './ownerDecor.ts';
import { buyOwnerFurniture, readOwnerFurniture, type OwnedFurniture } from './ownerFurniture.ts';
import { isPartitionId } from './ownerPartitions.ts';
import { ownerRoomSize, OWNER_ROOM_HALF_WIDTH } from './ownerRoom.ts';

type Wallet = Parameters<typeof buyOwnerFurniture>[0];

// A trial uses the next ID only in the paused scene. The save and wallet stay untouched.
export function buyPlacedFurniture(wallet: Wallet, preview: OwnedFurniture, pose: Layout,
  items: readonly Item[], house: number) {
  const inventory = readOwnerFurniture(wallet.ownerFurniture);
  const item = items.find(p => p.id === preview.id);
  const placement = pose[preview.id];
  if (preview.id !== 'owned-' + inventory.nextId || !item || !placement ||
    placement.x !== item.x || placement.z !== item.z || placement.turn !== item.turn ||
    placement.anchor !== item.anchor || (placement.inset??0)!==(item.inset??0) || (placement.offset??0)!==(item.offset??0)) {
    return { ok: false, reason: 'Pilihan berubah. Coba lagi dari toko.' } as const;
  }
  const reason = layoutError(items, house);
  if (reason) return { ok: false, reason } as const;
  const trade = buyOwnerFurniture(wallet, preview.sku);
  if (trade.ok) wallet.ownerDecor = pose;
  return trade;
}

// Only run pathfinding on release, taps and commit, never on pointermove.
export function layoutError(items: readonly Item[], house: number, checkAccess = true) {
  for (const item of items) {
    const reason = placementError(item, items, house);
    if (reason) return reason;
  }
  return checkAccess ? accessError(items, house) : '';
}

function snap(value: number, min: number, max: number) {
  if (value <= min + 0.12) return min;
  if (value >= max - 0.12) return max;
  return Math.round(value * 10) / 10;
}

// Sambungkan ujung panel yang segaris atau bersudut siku-siku saat jari mendekat.
function joinPanels(item: Item, x: number, z: number, panels: readonly Item[]) {
  let best = 0.23 ** 2;
  let targetX = x, targetZ = z;
  function consider(px: number, pz: number) {
    const d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < best) { best = d; targetX = px; targetZ = pz; }
  }
  for (const q of panels) {
    if (q.id === item.id) continue;
    const w = halfWidth(item) + halfWidth(q), d = halfDepth(item) + halfDepth(q);
    if (item.turn % 2 === q.turn % 2) {
      if (item.turn % 2) { consider(q.x, q.z - d); consider(q.x, q.z + d); }
      else { consider(q.x - w, q.z); consider(q.x + w, q.z); }
    } else {
      const dx = x < q.x ? -1 : 1, dz = z < q.z ? -1 : 1;
      consider(q.x + dx * w, q.z + dz * (d - item.depth));
      consider(q.x + dx * (w - item.depth), q.z + dz * d);
    }
  }
  return { x: targetX, z: targetZ };
}

const tables=new Set(['writingDesk','desk','teaTable','coffeeTable','diningTable']);
const kitchen = new Set(['corner','sink','counter','stove','refrigerator']);

// Align neighbouring modules only while dragging. Their colliders remain independent.
function joinModules(item:Item,x:number,z:number,items:readonly Item[]) {
  if(!Number.isInteger(item.turn))return;
  const sofa=item.sku==='loungeSeat';
  const family=tables.has(item.sku??'')?tables:kitchen;
  if(!sofa && !family.has(item.sku??'')) return;
  let best=.22**2, target;
  for(const q of items) {
    if(q.id===item.id || (sofa?q.sku!=='loungeSeat':!family.has(q.sku??''))) continue;
    if(sofa && Number.isInteger(q.turn) && item.turn%2!==q.turn%2){
      for(const side of [-1,1]){
        const dx=item.turn%2?0:side*(halfWidth(item)+halfWidth(q));
        const dz=item.turn%2?side*(halfDepth(item)+halfDepth(q)):0;
        const distance=(q.x+dx-x)**2+(q.z+dz-z)**2;
        if(distance<best){best=distance;target={x:q.x+dx,z:q.z+dz,turn:item.turn}}
      }
    }
    if(item.turn!==q.turn || Math.abs((item.top??0)-(q.top??0))>.08 && family===tables)continue;
    const delta=(q.width+item.width)/2;
    const px=item.turn%2?q.x:q.x+(x<q.x?-delta:delta);
    const pz=item.turn%2?q.z+(z<q.z?-delta:delta):q.z;
    const distance=(px-x)**2+(pz-z)**2;
    if(distance<best){best=distance;target={x:px,z:pz,turn:item.turn}}
  }
  return target;
}

export function snapToRoom(item: Item, house: number, x: number, z: number, panels: readonly Item[] = [], items:readonly Item[] = []) {
  const edge = OWNER_ROOM_HALF_WIDTH - 0.1 - halfWidth(item);
  const { extraDepth, extraWidth } = ownerRoomSize(house);
  const partition = isPartitionId(item.id);
  const depth = (partition ? 2.5 : 2.54) - halfDepth(item);
  const joined=joinModules(item,x,z,items);
  if(joined && !placementError({...item,...joined},items,house)) return joined;
  if (partition) ({ x, z } = joinPanels(item, x, z, panels));
  return {
    x: snap(x, -edge, edge + extraWidth),
    z: snap(z, -depth - extraDepth, depth),
    turn: item.turn,
  };
}

// Simulate the complete transaction before committing money, stock and placement together.
export function buyCart(wallet: Wallet, cart: readonly OwnedFurniture[], pose:Layout,items:readonly Item[], house:number) {
  const staged={...wallet,ownerFurniture:readOwnerFurniture(wallet.ownerFurniture)};
  const reason=layoutError(items,house);
  if(reason || !cart.length) return {ok:false,reason:reason||'Keranjang kosong'} as const;
  for(const entry of cart){
    const p=items.find(q=>q.id===entry.id),saved=pose[entry.id];
    if(!p || p.sku!==entry.sku || !saved || saved.x!==p.x || saved.z!==p.z || saved.turn!==p.turn ||
      saved.anchor!==p.anchor || (saved.inset??0)!==(p.inset??0) || (saved.offset??0)!==(p.offset??0) || entry.id!=='owned-'+staged.ownerFurniture.nextId)
      return {ok:false,reason:'Isi keranjang berubah. Coba lagi.'} as const;
    const trade=buyOwnerFurniture(staged,entry.sku);
    if(!trade.ok)return trade;
  }
  const amount=wallet.money-staged.money;
  wallet.ownerFurniture=staged.ownerFurniture;
  wallet.money=staged.money;
  wallet.ownerDecor=pose;
  return {ok:true,amount,name:'Paket '+cart.length+' perabot'} as const;
}

export function snapFurniture(item:Item,house:number,x:number,z:number,panels:readonly Item[],
  items:readonly Item[],enabled:boolean,group:ReadonlySet<string>){
  if(isPartitionId(item.id))return snapToRoom(item,house,x,z,panels,items);
  if(!enabled)return {x:Math.round(x*100)/100,z:Math.round(z*100)/100};
  const rest=group.has(item.id)?items.filter(p=>!group.has(p.id)):items;
  const fallback=snapToRoom(item,house,x,z,panels,rest);
  let best=.14**2,target:{x:number,z:number}=fallback;
  function check(px:number,pz:number){
    const dist=(px-x)**2+(pz-z)**2;
    if(dist<best){best=dist;target={x:px,z:pz}}
  }
  for(const q of rest){
    if(q.id===item.id||!q.solid||q.flat)continue;
    const w=halfWidth(q)+halfWidth(item),d=halfDepth(q)+halfDepth(item);
    if(Math.abs(x-q.x)>w+.14||Math.abs(z-q.z)>d+.14)continue;
    check(q.x+(x<q.x?-w:w),Math.abs(z-q.z)<.09?q.z:z);
    check(Math.abs(x-q.x)<.09?q.x:x,q.z+(z<q.z?-d:d));
  }
  return target!==fallback && !placementError({...item,...target},rest,house)?target:fallback;
}
