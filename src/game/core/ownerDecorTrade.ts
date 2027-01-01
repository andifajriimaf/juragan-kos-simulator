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
    placement.anchor !== item.anchor || (placement.offset??0)!==(item.offset??0)) {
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

const kitchen = new Set(['sink','counter','stove','refrigerator']);

// Align neighbouring modules only while dragging. Their colliders remain independent.
function joinModules(item:Item,x:number,z:number,items:readonly Item[]) {
  const sofa=item.sku==='loungeSeat';
  if(!sofa && !kitchen.has(item.sku??'')) return;
  let best=.22**2, target;
  for(const q of items) {
    if(q.id===item.id || item.turn!==q.turn || (sofa?q.sku!=='loungeSeat':!kitchen.has(q.sku??''))) continue;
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
