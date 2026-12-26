// Progres belanja untuk misi & milestone yang berkaitan dengan membeli barang.
//
// Model belanja hybrid: pesanan Toko Online HP (+15% ongkir) masuk daftar kirim
// dan baru tiba besok pagi di stok gudang, sedangkan beli langsung di Pasar RT 04
// masuk stok saat itu juga. Misi yang berbunyi "beli ..." harus menghitung kedua
// jalur (termasuk barang yang masih dikirim) supaya tidak menunggu pengiriman.
// Murni tanpa DOM/Three.js, aman untuk save lama yang belum punya field baru.

import type { GameState, PendingOnlineOrderKind } from '../../types.ts';

/** Kamar 101 sudah punya 1 kasur bawaan, jadi 1 pembelian menambah = 2 furnitur. */
const FIRST_PURCHASE_FURNITURE_TARGET = 2;

function positiveCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Jumlah furnitur yang sudah terpasang di kamar. */
export function countInstalledFurniture(state: GameState): number {
  const rooms = state.rooms;
  if (!Array.isArray(rooms)) return 0;
  let count = 0;
  for (let i = 0; i < rooms.length; i++) {
    const furniture = rooms[i]?.furniture;
    if (!furniture) continue;
    for (const owned of Object.values(furniture)) {
      if (owned) count += 1;
    }
  }
  return count;
}

/** Jumlah furnitur yang tersimpan di stok gudang (belum terpasang ke kamar). */
export function countStockedFurniture(state: GameState): number {
  const inventory = state.inventory;
  if (!inventory) return 0;
  let count = 0;
  for (const amount of Object.values(inventory)) {
    count += positiveCount(amount);
  }
  return count;
}

/** Jumlah unit pesanan Toko Online HP yang masih dalam pengiriman untuk satu jenis. */
export function countPendingOrdersOfKind(state: GameState, kind: PendingOnlineOrderKind): number {
  const list = state.pendingOnlineOrders;
  if (!Array.isArray(list)) return 0;
  let count = 0;
  for (let i = 0; i < list.length; i++) {
    const order = list[i];
    if (!order || order.kind !== kind) continue;
    count += positiveCount(order.quantity);
  }
  return count;
}

/** Jumlah unit furnitur yang masih dikirim Toko Online HP (tiba besok pagi). */
export function countPendingFurnitureOrders(state: GameState): number {
  return countPendingOrdersOfKind(state, 'furniture');
}

/** Jumlah tanaman hias yang masih dikirim Toko Online HP (tiba besok pagi). */
export function countPendingPlantOrders(state: GameState): number {
  return countPendingOrdersOfKind(state, 'plant');
}

/** Jumlah stok tanaman hias di gudang (beli Pasar RT 04 / kiriman online yang sudah tiba). */
export function countStockedPlants(state: GameState): number {
  const stock = state.plantStock;
  if (!stock) return 0;
  return positiveCount(stock.bonsai) + positiveCount(stock.maple);
}

/** Total furnitur yang sudah dibeli/dimiliki: terpasang + stok gudang + sedang dikirim. */
export function countOwnedFurniture(state: GameState): number {
  return countInstalledFurniture(state) + countStockedFurniture(state) + countPendingFurnitureOrders(state);
}

/** Stok kasur di gudang (Kasur Dasar atau Kasur Mewah) yang siap dipasang. */
export function countStockedBeds(state: GameState): number {
  const inventory = state.inventory;
  if (!inventory) return 0;
  return positiveCount(inventory.kasur) + positiveCount(inventory.kasur_mewah);
}

/** Ada kasur yang masih dikirim Toko Online HP (tiba besok pagi). */
export function hasPendingBedOrder(state: GameState): boolean {
  const list = state.pendingOnlineOrders;
  if (!Array.isArray(list)) return false;
  for (let i = 0; i < list.length; i++) {
    const order = list[i];
    if (!order || order.kind !== 'furniture') continue;
    if (order.itemId === 'kasur' || order.itemId === 'kasur_mewah') return true;
  }
  return false;
}

/** Ada dekor halaman atau tanaman hias yang sudah dibeli/dikirim/dipasang. */
function hasYardDecorOrPlants(state: GameState): boolean {
  const decor = state.yardDecor;
  if (decor && Object.values(decor).some(Boolean)) return true;
  if ((state.customPlants?.length ?? 0) > 0) return true;
  if (countStockedPlants(state) > 0) return true;
  return countPendingPlantOrders(state) > 0;
}

/** Misi "beli furnitur pertama / dekor / cat": sudah ada furnitur, dekor, atau cat (kamar/luar/tema). */
export function hasFurniturePurchaseOrPaint(state: GameState): boolean {
  if (countOwnedFurniture(state) >= FIRST_PURCHASE_FURNITURE_TARGET) return true;
  const rooms = state.rooms;
  if (Array.isArray(rooms) && rooms.some((r) => Boolean(r && r.wallPaint && r.wallPaint !== 'krem'))) return true;
  if (state.exteriorPaint && state.exteriorPaint !== 'default') return true;
  if (state.kosTheme && state.kosTheme !== 'klasik') return true;
  return hasYardDecorOrPlants(state);
}

/** Renovasi apa pun dianggap sah: upgrade, cat (kamar/luar), tema fasad, dekor halaman, atau tanaman hias. */
export function hasAnyRenovationPurchase(state: GameState): boolean {
  const upgrades = state.upgrades;
  if (upgrades && Object.values(upgrades).some(Boolean)) return true;
  if (state.exteriorPaint && state.exteriorPaint !== 'default') return true;
  if (state.kosTheme && state.kosTheme !== 'klasik') return true;
  const rooms = state.rooms;
  if (Array.isArray(rooms) && rooms.some((r) => Boolean(r && r.wallPaint && r.wallPaint !== 'krem'))) return true;
  return hasYardDecorOrPlants(state);
}

/** Dekor/tanaman halaman yang sudah dibeli/dipasang (termasuk stok & kiriman Toko Online). */
export function countYardDecorAndPlants(state: GameState): number {
  const decor = Object.values(state.yardDecor ?? {}).filter(Boolean).length;
  const placed = state.customPlants?.length ?? 0;
  return decor + placed + countStockedPlants(state) + countPendingPlantOrders(state);
}
