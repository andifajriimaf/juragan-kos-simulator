// Label prompt yang menyesuaikan keadaan objek (bukan teks statis):
// - Pintu kamar: kosong → "Periksa Kamar", terisi → "Ketuk/Buka-Tutup", menunggak → "Tagih Sewa".
// - Penghuni: ada keluhan → "Dengarkan Keluhan", menunggak → "Tagih Sewa", selain itu "Ngobrol".
// - Kasur → "Tidur" saat malam; AC rusak → "Perbaiki AC"; tanaman pot kering → "Siram".
// - Mesin laundry selesai → "Ambil Cucian"; warung Bu Dewi → beli / ambil titipan;
//   kurir Ojol siap → "Ambil Paket".
// Murni (tanpa DOM/THREE) supaya bisa dites & dipanggil tiap frame tanpa alokasi.

import type { GameState, InteractableInfo, RoomState } from '../../types.ts';
import { needsService } from '../economy/laundryOperations.ts';
import { isBuDewiOpenTime, isBuDewiPreparing } from '../economy/businessHours.ts';
import { getMarketShopNoticeLabel } from '../sideZone/marketHours.ts';
import { roomAcNeedsRepair } from './roomAcState.ts';

/** Jam malam untuk tombol "Tidur" di kasur (mulai 21.00 s/d 05.00). */
export function isBedtimeHour(timeOfDay: number): boolean {
  const h = ((timeOfDay % 24) + 24) % 24;
  return h >= 21 || h < 5;
}

/** True kalau penghuni kamar sedang menunggak / jatuh tempo sewa. */
function rentOverdue(room: RoomState): boolean {
  const status = room.tenant?.rentStatus;
  return status === 'due' || status === 'late';
}

export function resolveInteractionLabel(info: InteractableInfo, state: GameState): string {
  const room = info.roomIndex !== undefined ? state.rooms[info.roomIndex] : undefined;

  if (info.kind === 'door' && room) {
    // Kamar kosong: pemain membuka pintu untuk memeriksa kamarnya.
    if (!room.tenant) return `Periksa Kamar ${room.id}`;
    if (rentOverdue(room)) return `Tagih Sewa Kamar ${room.id}`;
    return room.doorOpen ? `Tutup Pintu Kamar ${room.id}` : `Ketuk Pintu Kamar ${room.id}`;
  }

  if (info.kind === 'tenant' && room?.tenant) {
    const t = room.tenant;
    const cmp = t.complaint;
    if (cmp && !cmp.resolved) return `Dengarkan Keluhan ${t.name}`;
    if (rentOverdue(room)) return `Tagih Sewa: ${t.name}`;
    return `Ngobrol: ${t.name}`;
  }

  if (info.kind === 'lamp' && room && info.id.startsWith('lamp_') && !info.id.startsWith('lamp_switch_')) {
    // Bohlam kamar: aksi "Perbaiki" hanya saat rusak; sakelar lampu sudah punya labelnya sendiri.
    return room.lampBroken ? `Perbaiki Lampu Kamar ${room.id}` : `Sakelar Lampu Kamar ${room.id}`;
  }

  if (info.kind === 'owner_room_entry') return 'Masuk Rumah';
  if (info.kind === 'owner_room_exit') return 'Keluar Rumah';
  if (info.kind === 'owner_room_bed') return 'Tidur';
  if (info.kind === 'owner_room_desk') return 'Baca Buku Catatan Juragan';
  if (info.kind === 'owner_room_activity') return info.label;
  if (info.kind === 'owner_room_switch') return 'Saklar Lampu Rumah';

  if (info.kind === 'bed_sleep' && room) {
    return isBedtimeHour(state.timeOfDay) ? `Tidur di Kasur Kamar ${room.id}` : `Kasur Kamar ${room.id}`;
  }

  if (info.kind === 'ac' && room) {
    return roomAcNeedsRepair(room) ? `Perbaiki AC Kamar ${room.id}` : `Cek AC Kamar ${room.id}`;
  }

  if (info.kind === 'laundry_sign' && state.laundryStaffHired) return 'WA Mbak Rini';
  if (info.kind === 'laundry_sign') return state.laundry?.acceptingOrders ? 'Tutup Laundry' : 'Buka Laundry';
  if (info.kind === 'laundry_machine') {
    const mIdx = info.laundryIndex ?? 0;
    const machine = state.laundry?.machines?.[mIdx];
    if (machine && (machine.status === 'idle' || machine.status === 'prep_wash') && needsService(machine)) {
      return `Servis Mesin #${mIdx + 1}`;
    }
    if (machine?.status === 'done') return `Ambil Cucian #${mIdx + 1}`;
    return info.label;
  }

  if (info.kind === 'warung_tenda') {
    if (isBuDewiPreparing(state.timeOfDay)) return 'Bu Dewi bersiap · buka 17.00';
    if (!isBuDewiOpenTime(state.timeOfDay)) return 'Warung Bu Dewi (buka 17.00)';
    // Warung Pecel seberang milik Bu Dewi: Juragan cuma bisa beli & antar titipan.
    const order = state.buDewiOrder;
    if (order && !order.pickedUp && order.status !== 'pending_wa') {
      return `Ambil Titipan ${order.itemLabel} Bu Dewi`;
    }
    return 'Beli di Warung Bu Dewi';
  }

  if (info.kind === 'market_shop_notice' && info.marketShop) {
    // Papan di depan ruko Pasar RT 04: tampilkan status "Toko Belum Buka / Toko Sudah Tutup".
    return getMarketShopNoticeLabel(info.marketShop, state.timeOfDay);
  }

  if (info.kind === 'ojol_courier') {
    const order = state.ojolOrder;
    if (order?.active) return `Ambil Paket ${order.itemLabel} (${order.tenantName})`;
    return info.label;
  }

  if (info.kind === 'placed_plant') {
    const plantId = info.id.replace(/^plant_/, '');
    const plant = state.customPlants?.find((p) => p.id === plantId);
    if (plant && plant.wateredDay !== state.day) {
      const plantLabel = plant.kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
      return `Siram ${plantLabel}`;
    }
    return info.label;
  }

  return info.label;
}
