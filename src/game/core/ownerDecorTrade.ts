import { accessError, halfDepth, halfWidth, placementError, type Item, type Layout } from './ownerDecor.ts';
import { buyOwnerFurniture, readOwnerFurniture, type OwnedFurniture } from './ownerFurniture.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_WIDTH } from './ownerRoom.ts';

type Wallet = Parameters<typeof buyOwnerFurniture>[0];

// A trial uses the next ID only in the paused scene. The save and wallet stay untouched.
export function buyPlacedFurniture(wallet: Wallet, preview: OwnedFurniture, pose: Layout,
  items: readonly Item[], house: number) {
  const inventory = readOwnerFurniture(wallet.ownerFurniture);
  const item = items.find(p => p.id === preview.id);
  const placement = pose[preview.id];
  if (preview.id !== 'owned-' + inventory.nextId || !item || !placement ||
    placement.x !== item.x || placement.z !== item.z || placement.turn !== item.turn ||
    placement.anchor !== item.anchor) {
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

export function snapToRoom(item: Item, house: number, x: number, z: number) {
  const edge = OWNER_ROOM_HALF_WIDTH - 0.1 - halfWidth(item);
  const depth = 2.54 - halfDepth(item);
  return {
    x: snap(x, -edge, edge + (house - 1) * OWNER_ROOM_ANNEX_WIDTH),
    z: snap(z, -depth, depth),
    turn: item.turn,
  };
}
