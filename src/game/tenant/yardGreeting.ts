import { renovationLine } from './yardLife.ts';
import type { GameState, TenantData } from '../../types.ts';
import { getTenantDecisionMemory } from './tenantMemory.ts';
import type { TenantDecisionKind } from './tenantLoyalty.ts';

const thanks: Partial<Record<TenantDecisionKind, string>> = {
  kasih_tempo: 'Makasih sudah kasih waktu buat bayar, Juragan.',
  turunkan_tarif: 'Sejak tarifnya turun, saya bisa nabung sedikit.',
  selesaikan_keluhan: 'Makasih sudah bantu beresin keluhan saya, ya.',
  dukung_cerita: 'Kemarin cerita ke Juragan bikin hati lega.',
  abaikan_keluhan: 'Kalau senggang, boleh dengar keluhan saya lagi?',
};

function greeting(state: GameState, index: number, tenant: TenantData, leaving: boolean): string {
  if (leaving) {
    if (tenant.archetype === 'mahasiswa') return 'Pamit kuliah dulu, Juragan!';
    if (tenant.archetype === 'karyawan') return 'Berangkat kerja dulu, ya. Sampai sore!';
    return 'Saya keluar sebentar, Juragan!';
  }
  if (tenant.complaint && !tenant.complaint.resolved) return 'Juragan, boleh mampir ke kamar saya nanti?';
  const renovation = renovationLine(state, index);
  if (renovation) return renovation;
  const memory = getTenantDecisionMemory(state, state.rooms[index].id, tenant.name);
  if (memory.lastDay !== null && memory.lastDay >= (tenant.movedInDay ?? 0) &&
      memory.lastDay <= state.day && state.day - memory.lastDay < 4 && memory.lastKind) {
    const line = thanks[memory.lastKind];
    if (line) return line;
  }
  if (tenant.activity === 'shopping_kios') return 'Mau titip camilan, Juragan?';
  if (tenant.activity === 'garden_bench') return 'Anginnya sejuk. Sini duduk sebentar!';
  if (tenant.archetype === 'mahasiswa') return 'Rehat dulu dari tugas. Juragan sudah makan?';
  if (tenant.trait === 'ramah') return 'Sini, Juragan! Ikut ngobrol, yuk.';
  return state.timeOfDay < 11 ? 'Pagi, Juragan! Sudah sarapan?' : 'Jangan lupa istirahat juga, ya!';
}

/** Session-only chatter. The decisions themselves already live in the save. */
export class YardGreetings {
  private readonly greeted = new WeakMap<TenantData, number>();
  private nextTime = 0;
  private readonly previous = new WeakMap<TenantData, string>();

  take(state: GameState, elapsed: number, index: number, leaving: boolean, neighbor = -1): string | undefined {
    if (index < 0 || elapsed < this.nextTime || state.timeOfDay < 6 || state.timeOfDay >= 20.5) return;
    const tenant = state.rooms[index]?.tenant;
    if (!tenant || this.greeted.get(tenant) === state.day || tenant.activity === 'sleeping') return;
    this.greeted.set(tenant, state.day);
    this.nextTime = elapsed + 45;
    const other = state.rooms[neighbor]?.tenant;
    const last = this.previous.get(tenant);
    let line = greeting(state, index, tenant, leaving);
    const available = (t: TenantData) => t.activity === 'chatting_yard' || t.activity === 'garden_bench';
    if (!leaving && other && other !== tenant && available(tenant) && available(other) &&
        !renovationLine(state, index) && (!tenant.complaint || tenant.complaint.resolved) &&
        this.greeted.get(other) !== state.day) {
      const invite = tenant.trait === 'ramah' ? 'Ngobrol bareng, yuk!' : 'Lagi istirahat juga?';
      const answer = other.trait === 'ramah' ? 'Iya, sini gabung!' : 'Iya, sebentar saja.';
      const exchange = invite + ' · ' + other.name + ' — ' + answer;
      if (last !== exchange) {
        line = exchange;
        this.greeted.set(other, state.day);
      }
    }
    if (last === line) {
      if (leaving) line = 'Saya berangkat dulu, Juragan!';
      else if (tenant.complaint && !tenant.complaint.resolved) line = 'Nanti tolong cek kamar saya, ya.';
      else if (tenant.trait === 'rapi' && state.trashSpots.some(s => s.active && s.roomIndex === null))
        line = 'Juragan, ada sampah di halaman.';
      else line = state.timeOfDay < 12 ? 'Semoga harinya lancar, Juragan!' : 'Sempat istirahat sebentar, Juragan?';
    }
    this.previous.set(tenant, line);
    return tenant.name + ' · ' + line;
  }
}
