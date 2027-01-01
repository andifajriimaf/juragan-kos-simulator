import { roomSku } from './ownerRoomProducts.ts';
import { builtInArt, manualAnchor, supportedBy } from './ownerWallFaces.ts';
import { resolveMount } from './ownerMounts.ts';
import { isOwnedId, type OwnedId, type FurnitureMount } from './ownerFurniture.ts';
import { isDoor, panelSpan, isPartitionId, PARTITION_LIMIT, PARTITIONS, partitionKind, type PartitionId } from './ownerPartitions.ts';
import { ownerRoomSize, OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_DEPTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from './ownerRoom.ts';

export const furnitureNames = {
  ...builtInArt,
  bed: 'Kasur', chair: 'Kursi kerja', desk: 'Meja kerja', wardrobe: 'Lemari', plant: 'Tanaman',
  slippers: 'Sandal', nightstand: 'Nakas', rug: 'Karpet', bin: 'Tempat sampah', satchel: 'Tas',
  powerStrip: 'Stopkontak', cabinet: 'Kabinet', bookshelf: 'Rak buku', hamper: 'Keranjang', fan: 'Kipas',
  sofa: 'Sofa', coffee: 'Meja kopi', mat: 'Karpet sofa', kitchen: 'Meja dapur', fridge: 'Kulkas',
  dining: 'Meja makan', leftSeat: 'Kursi makan 1', rightSeat: 'Kursi makan 2',
  plant1: 'Tanaman sofa', plant2: 'Tanaman dapur', plant3: 'Tanaman makan',
};
export type PieceId = keyof typeof furnitureNames | OwnedId | PartitionId;
export function isPieceId(id:string): id is PieceId { return Object.hasOwn(furnitureNames,id) || isOwnedId(id) || isPartitionId(id); }
export interface Placement { x: number; z: number; turn: number; anchor?: string; span?: number; offset?: number; inset?: number }
export type Layout = Partial<Record<PieceId, Placement>>;
export interface Item extends Placement {
  id: PieceId;
  width: number;
  depth: number;
  solid: boolean;
  flat?: boolean;
  label?: string;
  mount?: FurnitureMount;
  sku?: import('./ownerFurniture.ts').FurnitureSku;
  top?: number;
  height?: number;
}

export function readLayout(raw: unknown): Layout {
  const result: Layout = {};
  if (!raw || typeof raw !== 'object') return result;
  let partitions = 0;
  for (const [id, pose] of Object.entries(raw)) {
    if (!isPieceId(id) || !pose || typeof pose !== 'object') continue;
    const { x, z, turn, anchor } = pose;
    if (Number.isFinite(x) && Number.isFinite(z) && (Number.isInteger(turn) || (isOwnedId(id) && Number.isInteger(turn*2))) &&
      turn >= 0 && turn < 4 && Math.abs(x) <= 11 && z >= ownerRoomSize(4).back && z <= OWNER_ROOM_HALF_DEPTH) {
      if (isPartitionId(id) && ++partitions > PARTITION_LIMIT) continue;
      const owned = isOwnedId(id);
      const valid = typeof anchor === 'string' && (
        ((owned || Object.hasOwn(builtInArt,id)) && manualAnchor(anchor)) ||
        (owned && /^(ceiling:-?\d+:-?\d+|window|(?:left|right|back|annex)-[1-3]|owned-[1-9]\d{0,8})$/.test(anchor))
      );
      const span = panelSpan(partitionKind(id),pose.span);
      const offset = owned && valid && anchor.startsWith('owned-') && Number.isInteger(pose.offset) &&
        Math.abs(pose.offset)<=100 ? pose.offset : 0;
      const inset=owned && valid && anchor.startsWith('owned-') && Number.isInteger(pose.inset) &&
        Math.abs(pose.inset)<=100 ? pose.inset : 0;
      result[id] = { x, z, turn, ...(inset?{inset}:{}), ...(offset ? {offset} : {}), ...(span ? {span} : {}), ...(valid ? { anchor } : {}) };
    }
  }
  return result;
}

export function halfWidth(p: Item) { return Number.isInteger(p.turn) ? (p.turn % 2 ? p.depth : p.width) / 2 : (p.width+p.depth)*Math.SQRT1_2/2; }
export function halfDepth(p: Item) { return Number.isInteger(p.turn) ? (p.turn % 2 ? p.width : p.depth) / 2 : halfWidth(p); }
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
export function furnitureLabel(p: Item) {
  if (p.span) return (p.id.startsWith('partition-window-') ? 'Jendela ' : 'Tembok ') + p.span.toFixed(1) + ' m';
  if (p.label) return p.label;
  if (isOwnedId(p.id)) return 'Furnitur';
  if (isPartitionId(p.id)) {
    const kind = partitionKind(p.id);
    return kind ? PARTITIONS[kind].label : 'Partisi';
  }
  return furnitureNames[p.id];
}
function overlaps(p: Item, x: number, z: number, w: number, d: number) {
  return Math.abs(p.x - x) < halfWidth(p) + w - 0.001 &&
    Math.abs(p.z - z) < halfDepth(p) + d - 0.001;
}

export function placementError(p: Item, items: readonly Item[], house: number): string {
  // A mounted object must occupy an eligible, unique attachment point.
  if (p.mount && p.mount !== 'floor') {
    const point = resolveMount(p, items, house);
    if (!point) return 'Pilih titik pemasangan yang sesuai';
    if (p.mount==='surface') {
      if (items.some(q=>q.id!==p.id && q.anchor===p.anchor &&
        Math.abs((p.offset??0)-(q.offset??0)) < (p.width+q.width)*50+1 &&
        Math.abs((p.inset??0)-(q.inset??0)) < (p.depth+q.depth)*50+1)) return 'Tempat sudah terisi';
      const parent=items.find(q=>q.id===p.anchor);
      if(parent?.mount==='wall') {
        const box={...p,...point};
        for(const q of items) {
          if(q.id===p.id || q===parent || supportedBy(parent.anchor,q.id)) continue;
          if(q.mount==='wall') {
            const other=resolveMount(q,items,house);
            if(!other || point.y >= other.y+(q.height??0) || point.y+(p.height??0)<=other.y) continue;
            const pos=atOffset(other,0,q.depth/2);
            if(overlaps(box,pos.x,pos.z,halfWidth(q),halfDepth(q))) return 'Isi rak bertabrakan dengan hiasan';
          } else if((!q.mount || q.mount==='floor') && (q.height??1.1)>point.y &&
            overlaps(box,q.x,q.z,halfWidth(q),halfDepth(q))) return 'Isi rak terhalang perabot';
        }
      }
      return '';
    }
    if (items.some(q => q.id !== p.id && q.anchor === p.anchor)) return 'Titik sudah terisi';
    if(p.mount==='ceiling'){
      const footprint={...p,...point};
      for(const q of items){
        if(q.id===p.id || q.mount==='ceiling')continue;
        const mount=q.mount && q.mount!=='floor'?resolveMount(q,items,house):undefined;
        if(!isPartitionId(q.id) && (mount?.y??0)+(q.height??0)<=point.y)continue;
        const center=mount && q.mount!=='surface'?atOffset(mount,0,q.depth/2):mount??q;
        const box=mount?{...q,turn:mount.turn}:q;
        if(overlaps(footprint,center.x,center.z,halfWidth(box),halfDepth(box)))return 'Plafon terhalang';
      }
    }
    if (p.mount === 'wall' || p.mount === 'window') {
      // Wall items must not intersect tall floor furniture.
      const inward = atOffset(point, 0, p.depth / 2);
      const projected = { ...p, ...point, ...inward };
      if (p.mount === 'wall') {
        const top = point.y + (p.height ?? 0);
        if (point.roomWall === 'back' && Math.abs(point.x) < 1.21+p.width/2 &&
          point.y < 2.62 && top > .94) return 'Jangan tutup jendela';
        if (point.roomWall === 'left' && Math.abs(point.z-2) < .13+p.width/2 &&
          point.y < 1.5 && top > 1.05) return 'Jangan tutup saklar';
        for (const q of items) {
          if (q.id === p.id || q.mount !== 'wall') continue;
          const other = resolveMount(q,items,house);
          if (!other || point.y >= other.y+(q.height??0) || top <= other.y) continue;
          const pos = atOffset(other,0,q.depth/2);
          const box = {...q,turn:other.turn};
          if (overlaps(projected,pos.x,pos.z,halfWidth(box),halfDepth(box))) return 'Hiasan bertumpuk';
        }
      }
      if (items.some(q => q.id !== p.id && !supportedBy(p.anchor,q.id) && (!q.mount || q.mount === 'floor') &&
        (q.height ?? (q.id === 'wardrobe' ? 2.1 : q.id === 'bookshelf' || q.id === 'fridge' ? 1.8 : 1.1)) > point.y &&
        overlaps(projected, q.x, q.z, halfWidth(q), halfDepth(q)))) return 'Terhalang furnitur tinggi';
    }
    return '';
  }
  const { right, extraDepth } = ownerRoomSize(house);
  if (p.x - halfWidth(p) < -3.51 || p.x + halfWidth(p) > right - 0.09 ||
      p.z - halfDepth(p) < -2.55 - extraDepth || p.z + halfDepth(p) > 2.55) return 'Di luar kamar';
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

// Tapak penuh tetap dipakai saat menata. Saat berjalan hanya sisi kusen yang padat.
export function doorSides(p: Item) {
  return [-0.75,0.75].map(dx=>({...p,...atOffset(p,dx,0),width:0.5}));
}

// Periksa akses saat menata perabot, di luar render loop.
export function accessError(items: readonly Item[], house: number, mode: 'edit' | 'restore' = 'edit'): string {
  const { extraWidth, extraDepth } = ownerRoomSize(house);
  const maxX = 3.15 + extraWidth, minZ = -2.2 - extraDepth;
  const solids: Item[] = [];
  for(const p of items) if(p.solid) {
    if(isDoor(partitionKind(p.id))) solids.push(...doorSides(p));
    else solids.push(p);
  }
  const free = (x: number, z: number) => x >= -3.15 && x <= maxX && z >= minZ && z <= 2.3 &&
    !solids.some(p => overlaps(p, x, z, PLAYER_RADIUS, PLAYER_RADIUS));
  // Rasterisasi jejak sekali per perubahan. Antrean berisi indeks sel, tanpa objek per titik.
  const step = 0.15, entryZ = 1.3;
  const left = Math.round(3.15 / step), rear = Math.floor((entryZ - minZ) / step);
  const cols = left + Math.floor(maxX / step) + 1, rows = rear + Math.floor((2.3 - entryZ) / step) + 1;
  const grid = new Uint8Array(cols * rows);
  const queue = new Uint16Array(grid.length);
  for (const p of solids) {
    const w = halfWidth(p) + PLAYER_RADIUS - 0.001, d = halfDepth(p) + PLAYER_RADIUS - 0.001;
    const x0 = Math.max(0, left + Math.ceil((p.x - w) / step));
    const x1 = Math.min(cols - 1, left + Math.floor((p.x + w) / step));
    const z0 = Math.max(0, rear + Math.ceil((p.z - d - entryZ) / step));
    const z1 = Math.min(rows - 1, rear + Math.floor((p.z + d - entryZ) / step));
    for (let row = z0; row <= z1; row++) grid.fill(1, row * cols + x0, row * cols + x1 + 1);
  }
  let count = 0, furthestX = 0, furthestZ = entryZ;
  function visit(k: number) {
    if (grid[k] !== 0) return;
    grid[k] = 2;
    queue[count++] = k;
  }
  visit(rear * cols + left);
  for (let i = 0; i < count; i++) {
    const k = queue[i], col = k % cols;
    furthestX = Math.max(furthestX, (col - left) * step);
    furthestZ = Math.min(furthestZ, (Math.floor(k / cols) - rear) * step + entryZ);
    if (col > 0) visit(k - 1);
    if (col < cols - 1) visit(k + 1);
    if (k >= cols) visit(k - cols);
    if (k + cols < grid.length) visit(k + cols);
  }
  function near(x: number, z: number, distance: number) {
    for (let i = 0; i < count; i++) {
      const dx = (queue[i] % cols - left) * step - x;
      const dz = (Math.floor(queue[i] / cols) - rear) * step + entryZ - z;
      if (dx * dx + dz * dz < distance * distance) return true;
    }
    return false;
  }
  if (!near(-3.3, 2, 1)) return 'Buka jalur ke saklar';
  for (const p of items) {
    if (mode === 'edit' && isDoor(partitionKind(p.id))) {
      for (const dz of [-.45,.45]) {
        const stepOut = atOffset(p,0,dz);
        if (!free(stepOut.x,stepOut.z) || !near(stepOut.x,stepOut.z,.2))
          return 'Sisakan jalan di kedua sisi pintu';
      }
    }
    if(mode==='edit' && p.sku && (p.sku==='bed' || p.sku==='queenBed')){
      const wake=atOffset(p,0,1.49);
      if(!free(wake.x,wake.z) || !near(wake.x,wake.z,.23)) return 'Sisakan ruang di kaki kasur tambahan';
    } else if(mode==='edit' && p.sku && (roomSku(p.sku) || ['sofa','armchair','bench','stove','sink'].includes(p.sku)) && p.solid && p.sku!=='palm' && p.sku!=='monstera') {
      const front=atOffset(p,0,p.depth/2+.38);
      if(!free(front.x,front.z) || !near(front.x,front.z,.22)) return 'Buka akses depan '+furnitureLabel(p);
    }
    if (p.id === 'desk' && !near(p.x, p.z, 1.35)) return 'Buka jalur ke meja';
    if (p.id !== 'bed' && p.id !== 'chair') continue;
    const spot = atOffset(p, 0, p.id === 'bed' ? 1.49 : 0.76);
    if (!free(spot.x, spot.z) || !near(spot.x, spot.z, 0.23) ||
      (p.id === 'chair' && !free(p.x, p.z))) {
      return p.id === 'bed' ? 'Sisakan ruang di kaki kasur' : 'Sisakan ruang di belakang kursi';
    }
  }
  // Jalur boleh memutar, tetapi kedua sisi perluasan harus bisa dicapai.
  // Tata letak lama yang menutup lorong tetap bisa dimuat untuk diperbaiki di editor.
  if (house > 1 && mode === 'edit') {
    const edge = OWNER_ROOM_HALF_WIDTH + (house - 2) * OWNER_ROOM_ANNEX_WIDTH;
    if (furthestX < edge + PLAYER_RADIUS) return 'Buka jalur ke ruang tambahan';
    if (furthestZ > ownerRoomSize(house - 1).back - PLAYER_RADIUS) return 'Buka jalur ke ruang belakang';
  }
  return '';
}
