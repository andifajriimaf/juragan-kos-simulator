import { roomProducts } from './ownerRoomProducts.ts';
import type { GameState } from '../../types.ts';
import type { Layout } from './ownerDecor.ts';

export type FurnitureMount = 'floor' | 'surface' | 'wall' | 'window' | 'ceiling';
export interface FurnitureSpec {
  name: string; category: string; price: number; width: number; depth: number; height: number;
  mount: FurnitureMount; solid: boolean; flat: boolean; top?: number;
}
export const WEEKLY_ITEMS=['lantern','orchid','rattanLamp','stool'] as const;
export type WeeklySku=typeof WEEKLY_ITEMS[number];
export function weeklyItem(day=1) {
  return WEEKLY_ITEMS[Math.floor((Math.max(1,day)-1)/7)%WEEKLY_ITEMS.length];
}
export function isWeekly(sku: string):sku is WeeklySku { return WEEKLY_ITEMS.some(k=>k===sku); }
export function seasonalItem(day=1) {
  return Math.floor((Math.max(1,day)-1)/14)%2 ? 'fireworkMat' : 'crescentMat';
}
const seasonal=['crescentMat','fireworkMat','ketupatMat','pineMat'] as const;
export function seasonalItems(day=1):readonly FurnitureSku[]{
  const main=seasonalItem(day);
  return [main,main==='crescentMat'?'ketupatMat':'pineMat'];
}
export function isSpecial(sku:string) {
  return sku==='trophy'||sku==='jadePot' || sku==='coralLamp' || isWeekly(sku) || sku==='championSeat' || seasonal.some(id=>id===sku);
}
export const OWNER_FURNITURE_CATALOG = {
  ...roomProducts,
  lantern: {name:'Lentera senja', category:'Koleksi', price:115000, width:.46, depth:.46, height:.76, mount:'floor',solid:true,flat:false},
  orchid: {name:'Anggrek ungu', category:'Koleksi', price:85000, width:.58, depth:.54, height:.96, mount:'floor',solid:true,flat:false},
  rattanLamp: {name:'Lampu rotan', category:'Koleksi', price:195000, width:.56, depth:.56, height:1.63, mount:'floor',solid:true,flat:false},
  stool: {name:'Bangku batik', category:'Koleksi', price:125000, width:.62, depth:.62, height:.49, mount:'floor',solid:true,flat:false},
  bed: { name: 'Kasur kayu', category: 'Furnitur', price: 310000, width: 1.29, depth: 2.095, height: 0.985, mount: 'floor', solid: true, flat: false },
  desk: { name: 'Meja kerja', category: 'Furnitur', price: 220000, width: 1.16, depth: 0.609, height: 0.768, mount: 'floor', solid: true, flat: false, top: 0.768 },
  chair: { name: 'Kursi kayu', category: 'Furnitur', price: 125000, width: 0.46, depth: 0.46, height: 0.9, mount: 'floor', solid: true, flat: false },
  wardrobe: { name: 'Lemari kayu', category: 'Furnitur', price: 380000, width: 0.64, depth: 1.22, height: 2.05, mount: 'floor', solid: true, flat: false },
  nightstand: { name: 'Nakas kayu', category: 'Furnitur', price: 160000, width: 0.46, depth: 0.4, height: 0.553, mount: 'floor', solid: true, flat: false, top: 0.553 },
  bookshelf: { name: 'Rak buku', category: 'Furnitur', price: 260000, width: 0.73, depth: 0.34, height: 1.462, mount: 'floor', solid: true, flat: false },
  sink: { name: 'Bak cuci piring', category: 'Furnitur', price: 185000, width: .8, depth: .64, height: 1.17, mount: 'floor', solid: true, flat: false },
  stove: { name: 'Kompor dua tungku', category: 'Furnitur', price: 280000, width: .8, depth: .64, height: .93, mount: 'floor', solid: true, flat: false },
  pantry: { name: 'Lemari bumbu', category: 'Furnitur', price: 255000, width: 0.78, depth: 0.42, height: 1.52, mount: 'floor', solid: true, flat: false },
  vanity: { name: 'Meja rias kayu muda', category: 'Furnitur', price: 315000, width: 0.98, depth: 0.48, height: 1.52, mount: 'floor', solid: true, flat: false },
  drawers: { name: 'Lemari laci', category: 'Furnitur', price: 230000, width: 0.86, depth: 0.46, height: 0.83, mount: 'floor', solid: true, flat: false, top: 0.83 },
  sofa: { name: 'Sofa sage', category: 'Furnitur', price: 460000, width: 1.68, depth: 0.8, height: 0.9, mount: 'floor', solid: true, flat: false },
  armchair: { name: 'Kursi santai', category: 'Furnitur', price: 255000, width: 0.84, depth: 0.78, height: 0.88, mount: 'floor', solid: true, flat: false },
  coffeeTable: { name: 'Meja tamu jati', category: 'Furnitur', price: 165000, width: 0.96, depth: 0.52, height: 0.42, mount: 'floor', solid: true, flat: false, top: 0.42 },
  diningTable: { name: 'Meja makan kayu', category: 'Furnitur', price: 290000, width: 1.42, depth: 0.8, height: 0.76, mount: 'floor', solid: true, flat: false, top: 0.76 },
  bench: { name: 'Bangku panjang', category: 'Furnitur', price: 130000, width: 1.14, depth: 0.41, height: 0.46, mount: 'floor', solid: true, flat: false },
  files: { name: 'Laci arsip', category: 'Furnitur', price: 160000, width: 0.48, depth: 0.49, height: 0.63, mount: 'floor', solid: true, flat: false, top: 0.63 },
  writingDesk: { name: 'Meja tulis minimalis', category: 'Furnitur', price: 280000, width: 1.32, depth: 0.64, height: 0.77, mount: 'floor', solid: true, flat: false, top: 0.77 },
  fan: { name: 'Kipas retro', category: 'Elektronik', price: 175000, width: 0.5, depth: 0.5, height: 1.432, mount: 'floor', solid: true, flat: false },
  tv: { name: 'TV LED dengan meja kayu', category: 'Elektronik', price: 480000, width: 1.36, depth: 0.46, height: 1.185, mount: 'floor', solid: true, flat: false },
  desk_lamp: { name: 'Lampu meja', category: 'Elektronik', price: 75000, width: 0.256, depth: 0.256, height: 0.321, mount: 'surface', solid: false, flat: false },
  ac: { name: 'AC dinding', category: 'Elektronik', price: 1500000, width: 0.9, depth: 0.223, height: 0.3, mount: 'wall', solid: false, flat: false },
  radio: { name: 'Radio retro', category: 'Elektronik', price: 120000, width: 0.407, depth: 0.217, height: 0.422, mount: 'surface', solid: false, flat: false },
  laptop: { name: 'Laptop', category: 'Elektronik', price: 1800000, width: 0.35, depth: 0.304, height: 0.259, mount: 'surface', solid: false, flat: false },
  plant: { name: 'Monstera terakota', category: 'Dekorasi', price: 65000, width: 0.44, depth: 0.4, height: 0.95, mount: 'floor', solid: true, flat: false },
  rug: { name: 'Karpet tenun kecil', category: 'Dekorasi', price: 95000, width: 1.44, depth: 0.93, height: 0.04, mount: 'floor', solid: false, flat: true },
  hamper: { name: 'Keranjang anyaman', category: 'Dekorasi', price: 45000, width: 0.5, depth: 0.5, height: 0.575, mount: 'floor', solid: true, flat: false },
  bin: { name: 'Tempat sampah mini', category: 'Dekorasi', price: 25000, width: 0.25, depth: 0.25, height: 0.318, mount: 'floor', solid: false, flat: false },
  beanbag: { name: 'Bean bag sage', category: 'Dekorasi', price: 135000, width: 0.88, depth: 1.038, height: 0.88, mount: 'floor', solid: true, flat: false },
  shoe_rack: { name: 'Rak sepatu', category: 'Dekorasi', price: 110000, width: 0.67, depth: 0.325, height: 0.54, mount: 'floor', solid: true, flat: false },
  wall_clock: { name: 'Jam dinding', category: 'Dinding', price: 55000, width: 0.386, depth: 0.107, height: 0.386, mount: 'wall', solid: false, flat: false },
  family_photo: { name: 'Foto keluarga', category: 'Dinding', price: 40000, width: 0.42, depth: 0.109, height: 0.34, mount: 'wall', solid: false, flat: false },
  mirror: { name: 'Cermin dinding', category: 'Dinding', price: 90000, width: 0.49, depth: 0.077, height: 0.86, mount: 'wall', solid: false, flat: false },
  curtains: { name: 'Gorden sage', category: 'Dinding', price: 145000, width: 2.25, depth: 0.199, height: 1.447, mount: 'window', solid: false, flat: false },
  wall_shelf: { name: 'Rak dinding', category: 'Dinding', price: 95000, width: 0.74, depth: 0.26, height: 0.38, top: 0.38, mount: 'wall', solid: false, flat: false },
  painting: { name: 'Lukisan sawah', category: 'Dinding', price: 85000, width: 0.68, depth: 0.101, height: 0.5, mount: 'wall', solid: false, flat: false },
} as const satisfies Record<string, FurnitureSpec>;
export type FurnitureSku = keyof typeof OWNER_FURNITURE_CATALOG;
export const ROOM_ICONS = {
  sink: '🚰',
  stove: '🍳',
  pantry: '🫙',
  vanity: '🪞',
  drawers: '🗄️',
  sofa: '🛋️',
  armchair: '🪑',
  coffeeTable: '☕',
  diningTable: '🍽️',
  bench: '🪑',
  files: '🗃️',
  writingDesk: '✍️',
} satisfies Partial<Record<FurnitureSku, string>>;
export type RoomSku = keyof typeof ROOM_ICONS;
export const isRoomSku = (key: string): key is RoomSku => Object.hasOwn(ROOM_ICONS, key);

export const ROOM_MENUS: Record<string, readonly FurnitureSku[]> = {
  'Kamar mandi': ['tub','screenGlass','skinCare','shower','toilet','washbasin','towels','bathMat','mirror'],
  'Dapur': ['corner','bar','island','spices','counter','overhead','refrigerator','sink', 'stove', 'pantry', 'bin', 'wall_shelf'],
  'Kamar Tidur': ['closet','hanger','shoeBench','fullMirror','ovalMat','sheer','bamboo','floral','ceilingFan','cactus','bed','queenBed','bedLight','linen', 'wardrobe', 'nightstand', 'vanity', 'dresser','drawers', 'mirror', 'hamper', 'desk_lamp', 'curtains', 'fan', 'ac'],
  'Ruang Tamu': ['swing','porchSeat','gardenLight','snapshot','roundMat','squareMat','chandelier','ivy','monstera','aquarium','teakClock','sofa','loungeSeat','consoleTV','teaTable','palm','wallLight', 'armchair', 'coffeeTable', 'beanbag', 'rug', 'tv', 'plant', 'shoe_rack', 'painting', 'family_photo'],
  'Ruang Makan': ['brewer','cups','cookies','coffeeRack','fruit','bouquet','diningTable','pendant','vase','candle', 'bench', 'chair', 'wall_clock'],
  'Ruang Kerja': ['ergo','monitor','keys','ambient','pad','bonsai','writingDesk','journals','miniPot','figurine', 'files', 'desk', 'bookshelf', 'chair', 'laptop', 'desk_lamp', 'radio'],
};

export function shopSection(sku: FurnitureSku) {
  const category = OWNER_FURNITURE_CATALOG[sku].category;
  if (['Elektronik','Dekorasi','Dinding','Koleksi'].includes(category)) return category;
  return Object.keys(ROOM_MENUS).find(room => ROOM_MENUS[room].includes(sku)) ?? category;
}
export type OwnedId = `owned-${number}`;
export interface OwnedFurniture { id: OwnedId; sku: FurnitureSku }
export interface OwnerFurnitureInventory { nextId: number; items: OwnedFurniture[] }
export const OWNER_FURNITURE_LIMIT = 30;
export const isOwnedId = (id: string): id is OwnedId => /^owned-[1-9]\d{0,8}$/.test(id);
const isSku = (sku: unknown): sku is FurnitureSku =>
  typeof sku === 'string' && Object.hasOwn(OWNER_FURNITURE_CATALOG, sku);

export function readOwnerFurniture(raw: unknown): OwnerFurnitureInventory {
  const items: OwnedFurniture[] = [];
  let nextId = 1;
  if (raw && typeof raw === 'object') {
    if ('nextId' in raw && typeof raw.nextId === 'number' && Number.isSafeInteger(raw.nextId) &&
        raw.nextId > 0 && raw.nextId <= 1000000000) nextId = raw.nextId;
    if ('items' in raw && Array.isArray(raw.items)) {
      const seen = new Set<string>();
      for (const p of raw.items) {
        if (items.length >= OWNER_FURNITURE_LIMIT) break;
        if (!p || typeof p.id !== 'string' || !isOwnedId(p.id) || !isSku(p.sku) || seen.has(p.id)) continue;
        seen.add(p.id);
        items.push({ id: p.id, sku: p.sku });
        nextId = Math.max(nextId, Number(p.id.slice(6)) + 1);
      }
    }
  }
  return { nextId, items };
}

export function filterOwnedLayout(layout: Layout, inventory: OwnerFurnitureInventory): Layout {
  const valid = new Set(inventory.items.map(p => p.id));
  return Object.fromEntries(Object.entries(layout).filter(([id]) => !isOwnedId(id) || valid.has(id)));
}
type Wallet = Pick<GameState, 'money' | 'ownerDecor' | 'ownerFurniture'> & { day?:number };
type Trade = { ok: true; name: string; amount: number } | { ok: false; reason: string };
export const resalePrice = (sku: FurnitureSku) => Math.floor(OWNER_FURNITURE_CATALOG[sku].price / 2);
export function buyOwnerFurniture(state: Wallet, sku: FurnitureSku, marketPrice?: number): Trade {
  if (!isSku(sku)) return { ok: false, reason: 'Barang tidak tersedia.' };
  const inventory = readOwnerFurniture(state.ownerFurniture);
  if(sku==='trophy'||sku==='jadePot'||sku==='coralLamp')return {ok:false,reason:'Hadiah dekor eksklusif.'};
  if(sku==='championSeat') return {ok:false,reason:'Hadiah eksklusif lomba dekor.'};
  if(seasonal.some(id=>id===sku) && !seasonalItems(state.day).includes(sku))
    return {ok:false,reason:'Tunggu musim berikutnya.'};
  if(isWeekly(sku) && weeklyItem(state.day)!==sku) return {ok:false,reason:'Koleksi minggu ini sudah berganti.'};
  const item = OWNER_FURNITURE_CATALOG[sku];
  const price = marketPrice ?? item.price;
  // Harga promo tidak boleh melebihi katalog atau lebih rendah dari nilai jual kembali.
  if (!Number.isSafeInteger(price) || price < resalePrice(sku) || price > item.price)
    return { ok: false, reason: 'Harga barang tidak valid.' };
  if (inventory.items.length >= OWNER_FURNITURE_LIMIT || inventory.nextId > 999999999)
    return { ok: false, reason: 'Kapasitas furnitur penuh.' };
  if (!Number.isFinite(state.money) || state.money < price) return { ok: false, reason: 'Saldo tidak cukup.' };
  const id: OwnedId = `owned-${inventory.nextId}`;
  state.ownerFurniture = { nextId: inventory.nextId + 1, items: [...inventory.items, { id, sku }] };
  state.money -= price;
  return { ok: true, name: item.name, amount: price };
}

export function sellOwnerFurniture(state: Wallet, id: OwnedId): Trade {
  const inv = readOwnerFurniture(state.ownerFurniture);
  const item = inv.items.find(p => p.id === id);
  if (!item) return { ok: false, reason: 'Barang tidak ditemukan.' };
  if (state.ownerDecor?.[id]) return { ok: false, reason: 'Simpan barang ke gudang lewat Dekor terlebih dahulu.' };
  if (!Number.isFinite(state.money)) return { ok: false, reason: 'Saldo tidak valid.' };
  const amount = resalePrice(item.sku);
  state.ownerFurniture = { ...inv, items: inv.items.filter(p => p.id !== id) };
  state.money += amount;
  return { ok: true, name: OWNER_FURNITURE_CATALOG[item.sku].name, amount };
}
