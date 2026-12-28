import { resolveMount } from './ownerMounts.ts';
import { isOwnedId, type OwnedId, type FurnitureMount } from './ownerFurniture.ts';
import { OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from './ownerRoom.ts';

export const furnitureNames = {
  bed: 'Kasur', chair: 'Kursi kerja', desk: 'Meja kerja', wardrobe: 'Lemari', plant: 'Tanaman',
  slippers: 'Sandal', nightstand: 'Nakas', rug: 'Karpet', bin: 'Tempat sampah', satchel: 'Tas',
  powerStrip: 'Stopkontak', cabinet: 'Kabinet', bookshelf: 'Rak buku', hamper: 'Keranjang', fan: 'Kipas',
  sofa: 'Sofa', coffee: 'Meja kopi', mat: 'Karpet sofa', kitchen: 'Meja dapur', fridge: 'Kulkas',
  dining: 'Meja makan', leftSeat: 'Kursi makan 1', rightSeat: 'Kursi makan 2',
  plant1: 'Tanaman sofa', plant2: 'Tanaman dapur', plant3: 'Tanaman makan',
};
export type PieceId = keyof typeof furnitureNames | OwnedId;
export interface Placement { x: number; z: number; turn: number; anchor?: string }
export type Layout = Partial<Record<PieceId, Placement>>;
export interface Item extends Placement {
  id: PieceId;
  width: number;
  depth: number;
  solid: boolean;
  flat?: boolean;
  label?: string;
  mount?: FurnitureMount;
  top?: number;
  height?: number;
}

export function readLayout(raw: unknown): Layout {
  const result: Layout = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [id, pose] of Object.entries(raw)) {
    if ((!Object.hasOwn(furnitureNames, id) && !isOwnedId(id)) || !pose || typeof pose !== 'object') continue;
    const { x, z, turn, anchor } = pose;
    if (Number.isFinite(x) && Number.isFinite(z) && Number.isInteger(turn) &&
      turn >= 0 && turn <= 3 && Math.abs(x) <= 11 && Math.abs(z) <= 2.7) {
      Object.assign(result, { [id]: { x, z, turn, ...(isOwnedId(id) && typeof anchor === 'string' && /^(window|(?:left|right|back|annex)-[1-3]|owned-[1-9]\d{0,8})$/.test(anchor) ? { anchor } : {}) } });
    }
  }
  return result;
}

export function halfWidth(p: Item) { return (p.turn % 2 ? p.depth : p.width) / 2; }
export function halfDepth(p: Item) { return (p.turn % 2 ? p.width : p.depth) / 2; }
export function atOffset(p: Placement, dx: number, dz: number) {
  const angle = p.turn * Math.PI / 2;
  return {
    x: p.x + dx * Math.cos(angle) + dz * Math.sin(angle),
    z: p.z + dz * Math.cos(angle) - dx * Math.sin(angle),
  };
}
export function worldPoint(p: Placement, dx: number, dz: number, yaw = 0) {
  const q = atOffset(p, dx, dz);
  return { x: OWNER_ROOM_ORIGIN_X + q.x, y: 0, z: OWNER_ROOM_ORIGIN_Z + q.z,
    facingYaw: yaw + p.turn * Math.PI / 2 };
}

const flat = (p: Item) => p.flat ?? (p.id === 'rug' || p.id === 'mat');
export const furnitureLabel = (p: Item) => p.label ?? (isOwnedId(p.id) ? 'Furnitur' : furnitureNames[p.id]);
function overlaps(p: Item, x: number, z: number, w: number, d: number) {
  return Math.abs(p.x - x) < halfWidth(p) + w - 0.001 &&
    Math.abs(p.z - z) < halfDepth(p) + d - 0.001;
}

export function placementError(p: Item, items: readonly Item[], house: number): string {
  // A mounted object must occupy an eligible, unique attachment point.
  if (p.mount && p.mount !== 'floor') {
    const point = resolveMount(p, items, house);
    if (!point) return 'Pilih titik pemasangan yang sesuai';
    if (items.some(q => q.id !== p.id && q.anchor === p.anchor)) return 'Titik sudah terisi';
    if (p.mount === 'wall' || p.mount === 'window') {
      // Wall items must not intersect tall floor furniture.
      const inward = atOffset(point, 0, p.depth / 2);
      const projected = { ...p, ...point, ...inward };
      if (items.some(q => q.id !== p.id && (!q.mount || q.mount === 'floor') &&
        (q.height ?? (q.id === 'wardrobe' ? 2.1 : q.id === 'bookshelf' || q.id === 'fridge' ? 1.8 : 1.1)) > point.y &&
        overlaps(projected, q.x, q.z, halfWidth(q), halfDepth(q)))) return 'Terhalang furnitur tinggi';
    }
    return '';
  }
  const right = OWNER_ROOM_HALF_WIDTH + (house - 1) * OWNER_ROOM_ANNEX_WIDTH;
  if (p.x - halfWidth(p) < -3.51 || p.x + halfWidth(p) > right - 0.09 ||
      Math.abs(p.z) + halfDepth(p) > 2.55) return 'Di luar kamar';
  if (!flat(p) && overlaps(p, 0, 1.85, 0.64, 0.93)) return 'Jangan tutup pintu';
  if (p.solid && overlaps(p, -3.36, 2, 0.13, 0.24)) return 'Akses saklar terhalang';
  for (const q of items) {
    if (q.id === p.id || (q.mount && q.mount !== 'floor') || flat(p) !== flat(q)) continue;
    // Tempat sampah muat di bawah meja kerja.
    if ((p.id === 'bin' && q.id === 'desk') || (q.id === 'bin' && p.id === 'desk')) continue;
    if (overlaps(p, q.x, q.z, halfWidth(q), halfDepth(q))) return 'Bertabrakan dengan ' + furnitureLabel(q);
  }
  return '';
}

const PLAYER_RADIUS = 0.25;

// Periksa akses saat menata perabot, di luar render loop.
export function accessError(items: readonly Item[], house: number, mode: 'edit' | 'restore' = 'edit'): string {
  const maxX = 3.15 + (house - 1) * OWNER_ROOM_ANNEX_WIDTH;
  const solids = items.filter(p => p.solid);
  const free = (x: number, z: number) => x >= -3.15 && x <= maxX && z >= -2.2 && z <= 2.3 &&
    !solids.some(p => overlaps(p, x, z, PLAYER_RADIUS, PLAYER_RADIUS));
  const step = 0.15;
  const cols = Math.floor((maxX + 3.15) / step) + 1;
  const seen = new Set<number>();
  const queue = [21 + cols * 23];
  const reachable: {x: number; z: number}[] = [];
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i];
    if (seen.has(k)) continue;
    seen.add(k);
    const col = k % cols;
    const x = (col - 21) * step, z = (Math.floor(k / cols) - 23) * step + 1.3;
    if (!free(x, z)) continue;
    reachable.push({ x, z });
    if (col > 0) queue.push(k - 1);
    if (col < cols - 1) queue.push(k + 1);
    queue.push(k - cols, k + cols);
  }
  const near = (x: number, z: number, distance: number) =>
    reachable.some(q => Math.hypot(q.x - x, q.z - z) < distance);
  if (!near(-3.3, 2, 1)) return 'Buka jalur ke saklar';
  for (const p of items) {
    if (p.id === 'desk' && !near(p.x, p.z, 1.35)) return 'Buka jalur ke meja';
    if (p.id !== 'bed' && p.id !== 'chair') continue;
    const spot = atOffset(p, 0, p.id === 'bed' ? 1.49 : 0.76);
    if (!free(spot.x, spot.z) || !near(spot.x, spot.z, 0.23) ||
      (p.id === 'chair' && !free(p.x, p.z))) {
      return p.id === 'bed' ? 'Sisakan ruang di kaki kasur' : 'Sisakan ruang di belakang kursi';
    }
  }
  // Semua ruang tersambung berurutan. Cukup capai ruang terakhir lewat jalur mana pun.
  // Tata letak lama yang menutup lorong tetap bisa dimuat untuk diperbaiki di editor.
  if (house > 1 && mode === 'edit') {
    const edge = OWNER_ROOM_HALF_WIDTH + (house - 2) * OWNER_ROOM_ANNEX_WIDTH;
    if (!reachable.some(q => q.x >= edge + PLAYER_RADIUS)) return 'Buka jalur ke ruang tambahan';
  }
  return '';
}
