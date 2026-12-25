import type { GameState } from '../../types.ts';
import type { DailyTaskId } from './dailyTaskList.ts';
import { getRoomBlock } from '../economy/roomRent.ts';
import { getRoomCenterX } from '../tenant/tenantSchedule.ts';

export function rewardForLevel(baseRp: number, level: number) {
  const mult = [1, 1.25, 1.6, 2, 2.5, 3][Math.max(0, Math.min(5, level - 1))] ?? 1;
  return Math.round((baseRp * mult) / 500) * 500;
}

type Status = 'Tersedia' | 'Menunggu' | 'Dikerjakan' | 'Selesai' | 'Terlewat' | 'Terkunci';
type Step = { status: Status; hint: string; room?: number; gate?: boolean };
const pins = new WeakMap<GameState, {day: number; id: DailyTaskId; room?: number}>();

export function coffeeRooms(st: GameState) {
  return (st.rooms ?? []).filter(r => r.tenant).sort((a,b) =>
    (a.tenant?.satisfaction ?? 72) - (b.tenant?.satisfaction ?? 72));
}

export function taskStep(st: GameState, id: DailyTaskId, selected?: number): Step {
  const c = st.dailyChores?.day === st.day ? st.dailyChores : undefined;
  const done = id === 'sweep' ? c?.sweptMorning : id === 'water' ? c?.wateredAfternoon :
    id === 'coffee' ? (c?.coffeeSoldCount ?? 0) > 0 : c?.codDelivered;
  if (done) return {status:'Selesai',hint:'Sudah beres hari ini ✓'};
  if (id === 'sweep' || id === 'water') {
    const mins = 840 - Math.floor((st.timeOfDay ?? 0)*60);
    if (id === 'sweep') return mins > 0
      ? {status:'Tersedia', hint:`Sapu sebelum 14.00 · Sisa ${Math.floor(mins/60)} j ${mins%60} mnt`}
      : {status:'Terlewat',hint:'Lewat batas 14.00. Coba besok pagi.'};
    return mins > 0 ? {status:'Menunggu', hint:'Mulai 14.00 · Siram tanaman sore'}
      : {status:'Tersedia',hint:'Siram tanaman dan rapikan teras'};
  }
  if (id === 'coffee') {
    const r = (selected != null && st.rooms.find(r=>r.id === selected && r.tenant)) || coffeeRooms(st)[0];
    return r?.tenant ? {status:'Tersedia',room:r.id,hint:`Traktir ${r.tenant.name} · Kamar ${r.id}`}
      : {status:'Terkunci',hint:'Isi kamar dulu untuk mentraktir kopi.'};
  }
  const o = st.ojolOrder;
  if (!o?.active) return {status:'Menunggu',hint:'Menunggu pesanan Ojol/COD di gerbang.'};
  const room = st.rooms[o.roomIndex]?.id;
  const dest = o.tenantName + (room == null ? '' : ' · Kamar ' + room);
  if (!o.pickedUp) return {status:'Tersedia',gate:true,hint:`Ambil ${o.itemLabel} di gerbang untuk ${dest}`};
  if (o.placedAtDoor) return {status:'Dikerjakan',hint:(o.notifiedViaWa ? 'Menunggu konfirmasi ' : 'Di depan pintu. Kabari lewat WA · ') + dest};
  return {status:'Dikerjakan',room,hint:`Antar ${o.itemLabel} ke ${dest}. Jika terkunci, taruh di pintu.`};
}

export function togglePin(st: GameState, id: DailyTaskId, room?:number) {
  const old = pins.get(st);
  if (old?.day === st.day && old.id === id && (id !== 'coffee' || activePin(st)?.room === room)) pins.delete(st);
  else pins.set(st,{day:st.day,id,room});
}

export function activePin(st:GameState) {
  const pin = pins.get(st);
  if (!pin) return;
  if (pin.day !== st.day) { pins.delete(st); return; }
  const step = taskStep(st,pin.id,pin.room);
  if (step.status === 'Selesai' || step.status === 'Terlewat' || step.status === 'Terkunci') {
    pins.delete(st); return;
  }
  return { id:pin.id, ...step };
}

export interface MutablePinTarget {
  x: number;
  y: number;
  z: number;
  label: string;
}

/** Isi `out` dengan target pin aktif tanpa objek hasil baru (dipakai jalur render loop). */
export function fillPinTarget(st: GameState, out: MutablePinTarget): boolean {
  const pin = activePin(st);
  if (pin == null) return false;
  if (pin.gate) {
    out.x = 0;
    out.y = 1.3;
    out.z = 7.4;
    out.label = 'Gerbang Kos';
    return true;
  }
  if (pin.room != null) {
    const i = st.rooms.findIndex((r) => r.id === pin.room);
    if (i >= 0) {
      const room = st.rooms[i];
      const col = room.id % 100 - 1;
      const idx = col >= 0 && col < 3 ? (getRoomBlock(room) === 'B' ? 6 : 0) + col : i;
      out.x = getRoomCenterX(idx);
      out.y = room.floor === 2 ? 4.4 : 1.4;
      out.z = -3.6;
      out.label = 'Kamar ' + room.id;
      return true;
    }
  }
  if (pin.id === 'sweep' || pin.id === 'water') {
    if (pin.status !== 'Tersedia') return false;
    if (pin.id === 'sweep') {
      const trashSpots = st.trashSpots;
      for (let i = 0; i < trashSpots.length; i++) {
        const spot = trashSpots[i];
        if (spot.active) {
          out.x = spot.x;
          out.y = 0.6;
          out.z = spot.z;
          out.label = 'Halaman';
          return true;
        }
      }
    }
    out.x = 0;
    out.y = 0.9;
    out.z = 1.5;
    out.label = 'Halaman & Teras';
    return true;
  }
  return false;
}

export function pinTarget(st: GameState) {
  const out: MutablePinTarget = { x: 0, y: 0, z: 0, label: '' };
  return fillPinTarget(st, out) ? out : null;
}
