import { readGroups,readStyle,type StudioStyle } from './studioDesign.ts';
import { finishes,bulbs,type Gift } from './ownerCollections.ts';
import { cozyCorners } from './decorFestival.ts';
import { motifs } from './ownerPaintCatalog.ts';
import {remarks,type Change} from './homeVisit.ts';
import {recovery,type HomeAction} from './ownerActivities.ts';
import type { FloorSeed } from './ownerFloorPlan.ts';
import type { GameState } from '../../types.ts';
import { ownerHouseTier, type OwnerHouseTier } from './ownerHouseProgress.ts';
import { readLayout, isPieceId, type Layout, type PieceId } from './ownerDecor.ts';
import { OWNER_FURNITURE_CATALOG, isOwnedId, type FurnitureSku, type OwnerFurnitureInventory } from './ownerFurniture.ts';
import { isDoor, partitionKind } from './ownerPartitions.ts';

export const paints = ['Asli', 'Kapur', 'Sage', 'Terracotta', 'Biru kabut', 'Kembang', 'Garis rotan', ...motifs.map(m=>m.name)];
export const floors = ['Asli', 'Parket madu', 'Kayu jati', 'Keramik', 'Tegel batik', 'Batu alam', 'Marmer susu', 'Keramik vintage', 'Tatami'];
export const lights = ['Asli', 'Senja', 'Baca', 'Temaram'];
export const dyes = ['Asli', 'Gading', 'Hijau teh', 'Bata', 'Biru laut', 'Madu', 'Lavender','Saffron','Laguna'];
export const swatches = ['#e9d7bd', '#fbefd7', '#91b897', '#da8466', '#85aeca', '#e8b364', '#c3addc','#e79a26','#479f9e'];
export const themes = [
  { name: 'Japandi', wall: 1, floor: 1, lamp: 1 },
  { name: 'Scandinavian', wall: 1, floor: 6, lamp: 2 },
  { name: 'Tropical', wall: 2, floor: 8, lamp: 1 },
  { name: 'Modern Luxury', wall: 1, floor: 6, lamp: 1 },
  { name: 'Minimalis', wall: 2, floor: 3, lamp: 2 },
  { name: 'Jawa', wall: 6, floor: 4, lamp: 1 },
  { name: 'Modern', wall: 4, floor: 2, lamp: 2 },
  { name: 'Vintage', wall: 5, floor: 1, lamp: 3 },
];
export interface HomeLook extends StudioStyle {
  materials?: Partial<Record<PieceId,number>>;
  lamps?: Partial<Record<PieceId,[number,number]>>;
  automatic?:boolean;
  names?:{x:number;z:number;name:string}[];
  wall: number;
  floor: number;
  lamp: number;
  rooms?: FloorSeed[];
  sides?: Record<string,number>;
  parts?: Partial<Record<PieceId, number[]>>;
  openCurtains?: boolean;
  windowFrame?: number;
  colors: Partial<Record<PieceId, number>>;
}
export interface HomeDesign {
  tier: OwnerHouseTier;
  day: number;
  layout: Layout;
  look: HomeLook;
}
export interface HomePhoto {
  before: string;
  after: string;
  day: number;
}
export {activityFor,activityLabels,type HomeAction} from './ownerActivities.ts';
export interface OwnerLife {
  lastChange?:Change;
  groups?:Layout[];
  trophy?:boolean;
  gifts?:Gift[];
  wonWeek?:number;
  wishlist?: FurnitureSku[];
  ownedPaint?: number[];
  look: HomeLook;
  designs: (HomeDesign | null)[];
  album: HomePhoto[];
  awards: string[];
  lastUse: Partial<Record<HomeAction, number>>;
  visits: number;
}
export type HomeState = Pick<
  GameState,
  'ownerLife' | 'ownerHouse' | 'ownerFurniture' | 'ownerDecor' | 'money' | 'energy' | 'day'
>;
const index = (n: unknown, length: number) =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < length ? n : 0;
const day = (n: unknown) => index(n, 10_000_000);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export function readLook(raw?: unknown): HomeLook {
  const value = record(raw) ? raw : {};
  const colors: HomeLook['colors'] = {};
  if (record(value.colors)) {
    for (const [id, tone] of Object.entries(value.colors).slice(0, 100)) {
      if (isPieceId(id) && index(tone, dyes.length)) colors[id] = Number(tone);
    }
  }
  const parts: NonNullable<HomeLook['parts']>={};
  if(record(value.parts)) for(const [id,tones] of Object.entries(value.parts).slice(0,100)) {
    if(isPieceId(id) && Array.isArray(tones)) parts[id]=[0,1,2].map(i=>index(tones[i],dyes.length));
  }
  const materials:NonNullable<HomeLook['materials']>={},lamps:NonNullable<HomeLook['lamps']>={};
  if(record(value.materials))for(const [id,n] of Object.entries(value.materials).slice(-100))
    if(isPieceId(id)&&index(n,finishes.length))materials[id]=Number(n);
  if(record(value.lamps))for(const [id,v] of Object.entries(value.lamps).slice(-100))
    if(isPieceId(id)&&Array.isArray(v)&&Number.isInteger(v[1])&&v[1]>=0&&v[1]<=3)
      lamps[id]=[index(v[0],bulbs.length),v[1]];
  const names:NonNullable<HomeLook['names']>=[];
  if(Array.isArray(value.names))for(const p of value.names.slice(-64))
    if(record(p)&&typeof p.name==='string'&&p.name.trim()&&typeof p.x==='number'&&typeof p.z==='number'&&
      Math.abs(p.x)<12&&Math.abs(p.z)<12)names.push({x:p.x,z:p.z,name:p.name.trim().slice(0,28)});
  const rooms: FloorSeed[] = [];
  if (Array.isArray(value.rooms)) for (const seed of value.rooms.slice(-64)) {
    if (record(seed) && typeof seed.x === 'number' && typeof seed.z === 'number' &&
      Math.abs(seed.x)<=11 && Math.abs(seed.z)<=12 && index(seed.finish,floors.length))
      rooms.push({x:seed.x,z:seed.z,finish:Number(seed.finish)});
  }
  const sides: Record<string,number> = {};
  if (record(value.sides)) for (const [key,tone] of Object.entries(value.sides).slice(0,67)) {
    const outer = ['left','right','back'].includes(key);
    if ((outer || (/[+-]$/.test(key) && partitionKind(key.slice(0,-1)))) &&
        index(tone,outer ? paints.length : dyes.length)) sides[key]=Number(tone);
  }
  return {
    ...readStyle(value),
    ...(names.length?{names}:{}),
    ...(value.automatic===true?{automatic:true}:{}),
    ...(Object.keys(materials).length?{materials}:{}),
    ...(Object.keys(lamps).length?{lamps}:{}),
    ...(Object.keys(parts).length ? {parts} : {}),
    ...(value.openCurtains===true ? {openCurtains:true} : {}),
    ...(index(value.windowFrame,4)?{windowFrame:Number(value.windowFrame)}:{}),
    ...(rooms.length ? {rooms} : {}),
    ...(Object.keys(sides).length ? {sides} : {}),
    wall: index(value.wall, paints.length),
    floor: index(value.floor, floors.length),
    lamp: index(value.lamp, lights.length),
    colors,
  };
}
const photo = (s: unknown): s is string =>
  typeof s === 'string' && s.length <= 24000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);
export function readOwnerLife(input?: unknown): OwnerLife {
  const raw = record(input) ? input : {};
  const designs: (HomeDesign | null)[] = [null, null, null];
  if (Array.isArray(raw.designs))
    for (let i = 0; i < 3; i++) {
      const d: unknown = raw.designs[i];
      if (!record(d) || !record(d.layout) || Object.keys(d.layout).length > 100) continue;
      const layout = readLayout(d.layout);
      if (layout.bed && layout.desk && layout.chair)
        designs[i] = { tier: ownerHouseTier(d.tier), day: day(d.day), layout, look: readLook(d.look) };
    }
  const album: HomePhoto[] = [];
  if (Array.isArray(raw.album))
    for (const entry of raw.album.slice(0, 3)) {
      if (record(entry) && photo(entry.before) && photo(entry.after))
        album.push({ before: entry.before, after: entry.after, day: day(entry.day) });
    }
  const lastUse: OwnerLife['lastUse'] = {};
  if (record(raw.lastUse))
    for (const action of ['sofa', 'read', 'cook', 'tv','bath','drink','play'] as const) {
      if (day(raw.lastUse[action])) lastUse[action] = day(raw.lastUse[action]);
    }
  const awards = challenges.filter((c) => Array.isArray(raw.awards) && raw.awards.includes(c.id)).map((c) => c.id);
  const ownedPaint=motifs.map(m=>m.id).filter(id=>Array.isArray(raw.ownedPaint) && raw.ownedPaint.includes(id));
  const wishlist=Array.isArray(raw.wishlist) ? [...new Set(raw.wishlist.slice(0,100).filter(
    (s):s is FurnitureSku=>typeof s==='string' && Object.hasOwn(OWNER_FURNITURE_CATALOG,s)))] : [];
  const gifts:Gift[]=(['jadePot','coralLamp'] as const).filter(id=>Array.isArray(raw.gifts)&&raw.gifts.includes(id));
  const groups=readGroups(raw.groups);
  return { ...(typeof raw.lastChange==='string'&&Object.hasOwn(remarks,raw.lastChange)?{lastChange:raw.lastChange as Change}:{}), ...(raw.trophy===true?{trophy:true}:{}),...(groups.length?{groups}:{}), ...(gifts.length?{gifts}:{}), ...(day(raw.wonWeek)?{wonWeek:day(raw.wonWeek)}:{}), ...(wishlist.length ? {wishlist} : {}), ...(ownedPaint.length ? {ownedPaint} : {}), look: readLook(raw.look), designs, album, lastUse, awards, visits: day(raw.visits) };
}
export function roomStats(layout: Layout, look: HomeLook, inventory?: OwnerFurnitureInventory) {
  const ids = Object.keys(layout);
  const installed = new Set<FurnitureSku>();
  for (const p of inventory?.items ?? []) if (layout[p.id]) installed.add(p.sku);
  const wall = !!look.wall || Object.entries(look.sides ?? {}).some(([key,tone])=>
    tone>0 && (['left','right','back'].includes(key) || ids.includes(key.slice(0,-1))));
  const floor = !!look.floor || !!look.rooms?.length;
  const styled = Number(wall) + Number(floor) + Number(!!look.lamp);
  const painted = ids.some((id) => isPieceId(id) && !partitionKind(id) && (look.colors[id] || look.parts?.[id]?.some(Boolean)));
  const dividers = ids.filter((id) => partitionKind(id));
  const green = [...installed].some(k=>['bonsai','monstera','ivy','cactus','bouquet','jadePot'].includes(k)) || installed.has('palm') || installed.has('miniPot') || installed.has('plant') || installed.has('orchid');
  const reading = !!layout.bookshelf || installed.has('bookshelf');
  const cozy =
    installed.has('desk_lamp') || installed.has('lantern') || installed.has('rattanLamp') || !!look.lamp;
  const corners=cozyCorners(layout,inventory);
  const score = Math.min(
    100,
    10 +
      corners.length * 4 + styled * 8 +
      Number(painted) * 6 +
      Math.min(4, installed.size) * 6 +
      Number(dividers.length > 0) * 10 +
      Number(green) * 6 +
      Number(reading) * 6 +
      Number(cozy) * 6 +
      Number(!!layout.sofa || installed.has('loungeSeat') || installed.has('sofa')) * 8,
  );
  return {
    score, corners,
    bonus: Math.floor(score / 20) * 2,
    painted,
    surfaces: wall && floor,
    styled,
    green,
    reading,
    cozy,
    partition: dividers.length > 1,
    hasDoor: dividers.some((id) => isDoor(partitionKind(id))),
    kitchenSet: installed.has('counter') && installed.has('stove') && installed.has('sink'),
    spa: installed.has('shower') && installed.has('bathMat') && installed.has('towels'),
    table: !!layout.dining || installed.has('diningTable'),
    tv: installed.has('tv') || installed.has('consoleTV'),
  };
}
type Stats = ReturnType<typeof roomStats>;
export const challenges: {
  id: string;
  label: string;
  goal: string;
  amount: number;
  done: (s: Stats) => boolean;
}[] = [
  {
    id:'kitchenSet', label:'Dapur impian', goal:'Pasang kabinet dapur, kompor dan bak cuci. Bonus warna Saffron.', amount:45000,done:s=>s.kitchenSet,
  },
  {
    id:'spa', label:'Spa di rumah', goal:'Pasang shower, keset dan gantungan handuk. Bonus warna Laguna.', amount:40000,done:s=>s.spa,
  },
  {
    id: 'paint',
    label: 'Warna baru',
    goal: 'Ubah dinding, lantai, dan warna satu perabot.',
    amount: 25000,
    done: (s) => s.painted && s.surfaces,
  },
  {
    id: 'door',
    label: 'Ruang sendiri',
    goal: 'Pasang pintu dan satu sekat lagi.',
    amount: 35000,
    done: (s) => s.hasDoor && s.partition,
  },
  {
    id: 'book',
    label: 'Sudut baca',
    goal: 'Pasang rak buku, tanaman tambahan, dan pencahayaan.',
    amount: 65000,
    done: (s) => s.green && s.reading && s.cozy,
  },
  {
    id: 'comfy',
    label: 'Betah di rumah',
    goal: 'Capai 80 kenyamanan.',
    amount: 95000,
    done: (s) => s.score >= 80,
  },
];
export function awardDecor(life: OwnerLife, stats: Stats): number {
  let total = 0;
  for (const c of challenges)
    if (!life.awards.includes(c.id) && c.done(stats)) {
      life.awards.push(c.id);
      total += c.amount;
    }
  return total;
}
export function designError(d: HomeDesign, tier: number, current: Layout, inventory: OwnerFurnitureInventory) {
  if (tier !== d.tier) return 'Desain ini untuk rumah level ' + d.tier + '.';
  if (Object.keys(d.layout).some((id) => isOwnedId(id) && !inventory.items.some((item) => item.id === id)))
    return 'Ada perabot desain yang sudah dijual.';
  if (Object.keys(current).some((id) => isPieceId(id) && !isOwnedId(id) && !partitionKind(id) && !d.layout[id]))
    return 'Perabot bawaan berubah setelah renovasi. Buat desain baru.';
  return '';
}
export function restAtHome(state: HomeState, action: HomeAction, layout: Layout, mealBonus = 0) {
  const life = (state.ownerLife ??= readOwnerLife());
  if (life.lastUse[action] === state.day) return 0;
  const energy = state.energy ?? 100;
  const base = recovery[action];
  if(!base) return 0;
  const gain = Math.min(100 - energy, base + (action === 'cook' ? mealBonus : 0) + roomStats(layout, life.look, state.ownerFurniture).bonus);
  if (gain <= 0) return 0;
  state.energy = energy + gain;
  life.lastUse[action] = state.day;
  return gain;
}
export function guestComment(stats: Stats, visits: number) {
  const lines: string[] = [];
  if (stats.hasDoor)
    lines.push('Wah, sekarang bisa tutup pintu kalau mau istirahat. Kamar jadi lebih pribadi, ya!');
  if (stats.reading && stats.cozy) lines.push('Lampunya pas buat baca buku. Kapan-kapan saya pinjam satu, ya?');
  if (stats.green) lines.push('Tanamannya bikin rumah ini terasa adem. Jangan lupa dibawa ke teras sesekali, ya.');
  if (stats.table) lines.push('Meja makannya sudah siap. Besok saya bawakan pisang goreng buat teman ngopi!');
  if (stats.tv) lines.push('Kalau nanti ada pertandingan, boleh saya ikut nonton di sini?');
  if (stats.painted || stats.styled)
    lines.push('Dari pintu tadi saya sudah lihat warna barunya. Cocok sekali sama rumah ini!');
  if (!lines.length)
    lines.push('Tempat ini punya banyak kemungkinan. Kalau saya, dekat jendela itu enak buat baca koran pagi.');
  return lines[visits % lines.length];
}
