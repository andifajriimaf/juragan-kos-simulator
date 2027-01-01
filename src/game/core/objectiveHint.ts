// Teks petunjuk objektif HUD (satu baris di kiri atas) — dulu rantai if/else ±65 baris di main.ts.
// Murni: semua nilai datang dari parameter, formatting uang memakai `formatRp` dari data.

import type { GameState, RoomState } from '../../types';
import type { StoryChapter } from '../../story/story.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { formatRp, roomHasBed } from '../../data/data.ts';
import { countStockedBeds, hasPendingBedOrder } from './shopPurchaseProgress.ts';

export interface ObjectiveHintInput {
  state: GameState;
  /** Bab yang sedang aktif (`getActiveChapter`). */
  activeChap: StoryChapter | null;
  /** Semua misi bab aktif sudah selesai. */
  chapReady: boolean;
  /** Kamar dengan sewa jatuh tempo/menunggak, kalau ada. */
  dueTenant?: RoomState;
  /** Kamar dengan lampu rusak, kalau ada. */
  brokenLamp?: RoomState;
  /** Kamar dengan cerita pribadi yang siap dilanjutkan, kalau ada. */
  readyArcRoom?: RoomState;
  /** Prefix "Panduan 1/3 · " di hari pertama (kosong di hari lain). */
  day1Prefix: string;
  /** Jumlah tumpukan sampah aktif. */
  activeTrash: number;
  /** P4-22: target akhir berikutnya setelah level maksimal, kalau ada. */
  endgameGoalLabel?: string | null;
}

/** Satu baris petunjuk objektif untuk HUD, sesuai kondisi paling mendesak. */
export function computeObjectiveHint(input: ObjectiveHintInput): string {
  const { state } = input;
  const heldOjol =
    state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor
      ? state.ojolOrder
      : null;
  const heldKresek =
    state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor
      ? state.buDewiOrder
      : null;
  const waPendingOjol =
    state.ojolOrder?.active && state.ojolOrder.placedAtDoor && !state.ojolOrder.notifiedViaWa
      ? state.ojolOrder
      : null;
  const waPendingKresek =
    state.buDewiOrder && state.buDewiOrder.pickedUp && state.buDewiOrder.placedAtDoor && !state.buDewiOrder.notifiedViaWa
      ? state.buDewiOrder
      : null;

  if (heldOjol) {
    const rId = state.rooms[heldOjol.roomIndex]?.id ?? '';
    return `📦 Bawa Paket (${heldOjol.itemLabel}) → Antar ke Kamar ${rId} (${heldOjol.tenantName})!`;
  }
  if (heldKresek) {
    const rId = state.rooms[heldKresek.roomIndex]?.id ?? '';
    return `🛍️ Bawa Kresek (${heldKresek.itemLabel}) → Antar ke Kamar ${rId} (${heldKresek.tenantName})!`;
  }
  if (waPendingOjol) {
    const rId = state.rooms[waPendingOjol.roomIndex]?.id ?? '';
    return `📱 Paket ditaruh di depan Kamar ${rId} → Buka HP (WA) kabari ${waPendingOjol.tenantName}!`;
  }
  if (waPendingKresek) {
    const rId = state.rooms[waPendingKresek.roomIndex]?.id ?? '';
    return `📱 Kresek ditaruh di depan Kamar ${rId} → Buka HP (WA) kabari ${waPendingKresek.tenantName}!`;
  }

  const { activeChap, chapReady } = input;
  if (chapReady && activeChap) {
    return `✅ Selesai! Ketuk untuk klaim Lv ${activeChap.id} (+${formatRp(activeChap.rewardMoney)})`;
  }
  if (state.nightGuest.active) return 'Ada tamu lewat jam malam di teras! Segera tegur & usir.';
  if (state.wifiBroken) return 'Router WiFi di dinding teras merah! Dekati lalu restart.';
  if (input.dueTenant?.tenant) {
    return `Tagih uang sewa ke ${input.dueTenant.tenant.name} di Kamar ${input.dueTenant.id}!`;
  }
  if (activeChap?.id === 1) {
    const yard = state.trashSpots.filter(t => t.active && t.roomIndex === null).length;
    if (yard && input.activeTrash) return input.day1Prefix + 'Bersihkan halaman dan teras · tersisa ' + yard + ' tumpukan sampah.';
    if (input.brokenLamp && state.rooms.some(r => r.id === 103 && r.lampBroken)) return input.day1Prefix + 'Perbaiki lampu rusak di Kamar 103 · ketuk lampu.';
  }
  if (input.activeTrash > 0 && activeChap?.id !== 1) {
    const yardCount = state.trashSpots.filter((t) => t.active && t.roomIndex === null).length;
    const roomNums = state.trashSpots
      .filter((t) => t.active && t.roomIndex !== null)
      .map((t) => state.rooms[t.roomIndex!]?.id)
      .filter(Boolean);
    const locParts: string[] = [];
    if (yardCount > 0) locParts.push(`${yardCount} di halaman`);
    if (roomNums.length > 0) locParts.push(`${roomNums.length} di Kamar ${roomNums.join(', ')}`);
    return `${input.day1Prefix}Bersihkan ${input.activeTrash} tumpukan sampah: ${locParts.join(' & ')}.`;
  }
  if (input.brokenLamp && activeChap?.id !== 1) {
    return `${input.day1Prefix}Perbaiki lampu rusak di Kamar ${input.brokenLamp.id} (ketuk saklarnya).`;
  }
  if (
    !state.rooms.some((r) => !r.tenant && roomHasBed(r)) &&
    state.rooms.some((r) => !r.tenant && !roomHasBed(r)) &&
    (state.prospectiveTenant || (activeChap && activeChap.id <= 2))
  ) {
    const needBedRoom = state.rooms.find((r) => !r.tenant && !roomHasBed(r));
    const bedRoomId = needBedRoom?.id ?? 101;
    if (countStockedBeds(state) > 0) {
      return `🛏️ Pasang Kasur dari stok ke Kamar ${bedRoomId} (HP → Toko Online)`;
    }
    if (hasPendingBedOrder(state)) {
      return `🛏️ Kasur Kamar ${bedRoomId} sedang dikirim — tiba besok pagi.`;
    }
    return `🛏️ Beli Kasur untuk Kamar ${bedRoomId} di HP → Toko Online (atau Pasar RT 04 → Toko Furnitur)`;
  }
  // Urutan Hari 1 mengikuti alur 10 menit pertama: rapikan halaman → perbaiki lampu →
  // beli furnitur pertama → baru sambut calon penghuni, wawancara, & tentukan harga sewa.
  if (
    activeChap?.id === 1 &&
    !activeChap.missions.find((m) => m.id === 'l1_upgrade')?.isDone(state)
  ) {
    return `${input.day1Prefix}🛋️ Panduan Toko Online: HP → Toko Online atau Pasar RT 04 → Toko Furnitur, beli furnitur pertama sebelum menyambut calon penghuni!`;
  }
  if (state.prospectiveTenant && state.rooms.some((r) => !r.tenant && roomHasBed(r))) {
    return `${input.day1Prefix}Temui calon anak kos (${state.prospectiveTenant.name}) di gerbang depan.`;
  }
  if (activeChap?.id === 2 && (ensureStoryProgress(state).waOpenedCount ?? 0) < 1) {
    return 'Panduan Chat WA: buka HP → WhatsApp untuk cek pesan, keluhan, & paket anak kos!';
  }
  if (activeChap?.id === 2 && (ensureStoryProgress(state).dailyActivityCount ?? 0) < 1) {
    return 'Panduan Aktivitas Harian: sapu halaman pagi atau siram tanaman sore!';
  }
  if ((state.energy ?? 100) <= 0) {
    return 'Stamina habis — pulang ke Rumah Juragan di seberang jalan & tidur di kasur untuk pulihkan Energi!';
  }
  if (state.timeOfDay >= 21.5) {
    return 'Sudah malam — pulang ke Rumah Juragan di seberang jalan & tidur di kasur untuk pulihkan Energi & ganti hari!';
  }
  if (activeChap) {
    return `Lv ${activeChap.id} · ${activeChap.objectiveLabel}`;
  }
  if (input.readyArcRoom?.tenant) {
    return `★! ${input.readyArcRoom.tenant.name} (Kamar ${input.readyArcRoom.id}) mau bicara soal ceritanya — dekati & ajak ngobrol!`;
  }
  if (input.endgameGoalLabel) {
    return `🏆 Target akhir: ${input.endgameGoalLabel}`;
  }
  return 'Semua Bab Cerita tamat! Kamu adalah Juragan Sultan Kos Berkah!';
}
