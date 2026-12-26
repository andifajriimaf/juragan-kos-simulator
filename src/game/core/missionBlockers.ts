// Deteksi misi yang berisiko membuat pemain "terjebak" (P4-20).
//
// Misi bab cerita bersifat deklaratif (`isDone` membaca state), jadi sebagian bisa
// mustahil selesai untuk sementara — mis. minta 12 kamar terisi padahal kos baru punya
// 3 kamar, atau butuh Laundry padahal usaha belum dibuka. Modul ini memeriksa misi bab
// aktif dan mengembalikan alasan + cara membukanya supaya pemain tidak bingung
// menunggu tanpa arah. Pure logic, tanpa DOM/Three.js.

import type { GameState, RoomState } from '../../types.ts';
import type { StoryChapter } from '../../story/story.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import { formatRp } from '../../data/data.ts';
import {
  blockBFloor2MissingRequirements,
  blockBMissingRequirements,
  fasadMewahMissingRequirements,
  floor2MissingRequirements,
  kosGuardMissingRequirements,
  laundryMewahMissingRequirements,
} from '../progressionRules.ts';
import { isMissionDone } from './missionProgress.ts';
import { countStockedBeds, hasPendingBedOrder } from './shopPurchaseProgress.ts';
import { hasOwnedFishingRod } from '../sideZone/fishingRules.ts';
import { getGardenSeedStock } from '../sideZone/gardenRules.ts';

export type BlockerSeverity = 'blocked' | 'slow';

export interface ChapterBlocker {
  missionId: string;
  missionLabel: string;
  /** `blocked` = mustahil sampai sesuatu dibuka; `slow` = bisa, tapi menunggu/mahal. */
  severity: BlockerSeverity;
  reason: string;
  fix: string;
}

export const PREMIUM_FACILITY_IDS = [
  'fasad_mewah',
  'kolam_mewah',
  'laundry_mewah',
  'lantai_2',
  'lahan_baru',
] as const;

function suffixOf(missionId: string): string {
  return missionId.replace(/^l\d+_/, '');
}

function parseRequiredCount(label: string): number {
  const match = label.match(/(\d+)\s+(?:kamar|penghuni|pelanggan|cerita|Heart Event|Festival|hari|perbaikan|keluhan)/i);
  return match ? Number(match[1]) : 0;
}

function parseMoneyTarget(label: string): number {
  const juta = label.match(/Rp\s*([\d.,]+)\s*juta/i);
  if (juta) return Math.round(Number(juta[1].replace(',', '.')) * 1_000_000);
  const ribu = label.match(/Rp\s*([\d.,]+)\s*ribu/i);
  if (ribu) return Math.round(Number(ribu[1].replace(',', '.')) * 1_000);
  return 0;
}

function parseRatingTarget(label: string): number {
  const match = label.match(/Rating(?:\s+Kos)?(?:\s+minimal)?\s*([\d.,]+)/i);
  return match ? Number(match[1].replace(',', '.')) : 0;
}

function roomsOf(state: GameState): RoomState[] {
  return Array.isArray(state.rooms) ? state.rooms : [];
}

/** Perkiraan pemasukan sewa per hari (semua kamar terisi, siklus tagihan 10 hari). */
function estimateDailyRentIncome(state: GameState): number {
  const cycle = Math.max(1, BILLING_CYCLE_DAYS);
  const perCycle = roomsOf(state).reduce((sum, room) => sum + (room.tenant?.agreedRent ?? 0), 0);
  return perCycle / cycle;
}

function missingListText(missing: readonly string[]): string {
  return missing.length > 0 ? missing.join(', ') : '';
}

/** Periksa misi bab yang belum selesai dan kembalikan yang berisiko macet/menunggu lama. */
export function findChapterBlockers(state: GameState, chapter: StoryChapter): ChapterBlocker[] {
  const rooms = roomsOf(state);
  const roomCapacity = rooms.length;
  const bedRooms = rooms.filter((r) => Boolean(r.furniture?.kasur || r.furniture?.kasur_mewah)).length;
  const stockedBeds = countStockedBeds(state);
  const pendingBedOrder = hasPendingBedOrder(state);
  const occupied = rooms.filter((r) => r.tenant !== null).length;
  const out: ChapterBlocker[] = [];

  for (const mission of chapter.missions) {
    if (isMissionDone(state, mission)) continue;
    const suffix = suffixOf(mission.id);
    const push = (severity: BlockerSeverity, reason: string, fix: string) =>
      out.push({ missionId: mission.id, missionLabel: mission.label, severity, reason, fix });

    if (suffix === 'tenants' || suffix === 'fill2' || suffix === 'full_f1') {
      const required = parseRequiredCount(mission.label);
      if (required > 0 && required > roomCapacity) {
        push(
          'blocked',
          `Misi ini minta ${required} kamar terisi, sedangkan kos baru punya ${roomCapacity} kamar.`,
          'Bangun ekspansi dulu (HP → Renovasi → Ekspansi atau Pasar RT 04 → Toko Cat, Dekor & Material: Lantai 2 / Blok B) supaya kamar bertambah.'
        );
        continue;
      }
      if (required > bedRooms) {
        const bedFix =
          stockedBeds > 0
            ? 'Pasang kasur dari stok ke kamar kosong (HP → Toko Online → pilih kamar → Pasang, atau HP → Kamar Kos).'
            : pendingBedOrder
              ? 'Kasur pesanan Toko Online tiba besok pagi — pasang di kamar kosong setelah tiba.'
              : 'Beli kasur di HP → Toko Online atau Pasar RT 04 → Toko Furnitur, lalu pasang di kamar yang masih kosong.';
        push(
          'slow',
          `${required - bedRooms} kamar belum ada kasurnya, jadi belum bisa diisi penghuni (${bedRooms}/${roomCapacity} kamar siap).`,
          bedFix
        );
      }
      continue;
    }

    if (suffix === 'rating') {
      const target = parseRatingTarget(mission.label);
      if (target > 5) {
        push('blocked', `Target rating ${target.toFixed(1)}★ melebihi batas maksimal 5.0★.`, 'Laporkan ini sebagai bug balancing.');
        continue;
      }
      if (occupied === 0) {
        push('slow', 'Rating hanya naik setelah ada penghuni yang menilai kos.', 'Isi minimal 1 kamar dulu (sambut calon penghuni di gerbang).');
      } else if (state.rating < target && state.rating < 3.0) {
        push(
          'slow',
          `Rating sekarang ${state.rating.toFixed(1)}★ — perlu perbaikan fasilitas & keluhan agar naik ke ${target.toFixed(1)}★.`,
          'Selesaikan keluhan di WA, servis furnitur rusak, dan rapikan halaman untuk menaikkan rating.'
        );
      }
      continue;
    }

    if (suffix === 'income' || suffix === 'cash') {
      const target = parseMoneyTarget(mission.label);
      if (target <= 0) continue;
      const remaining = Math.max(0, target - (suffix === 'cash' ? state.money : state.totalEarned));
      if (remaining <= 0) continue;
      const daily = estimateDailyRentIncome(state);
      if (daily <= 0) {
        push(
          'slow',
          `Butuh ${formatRp(remaining)} lagi, tapi belum ada pemasukan sewa berjalan.`,
          'Isi kamar terisi & tagih sewa tiap 10 hari (HP → Tagihan) supaya omset bertambah.'
        );
        continue;
      }
      const days = Math.ceil(remaining / daily);
      if (days > 60) {
        push(
          'slow',
          `Dengan sewa saat ini, target masih sekitar ${days} hari lagi (${formatRp(daily)}/hari).`,
          'Tambah kamar terisi, naikkan tarif, atau buka usaha sampingan (Laundry) untuk mempercepat omset.'
        );
      }
      continue;
    }

    if (suffix === 'served') {
      if (state.sideBusiness !== 'laundry') {
        push(
          'slow',
          'Misi ini menghitung pelanggan Laundry, sedangkan usaha Laundry belum dibuka.',
          'Buka Usaha Laundry Kiloan (butuh Lahan Blok B, kamar 301–303 penuh, & Kang Ujang).'
        );
      }
      continue;
    }

    if (suffix === 'harvest') {
      if (!state.leftLotGarden) {
        push('slow', 'Kebun KosKita belum aktif di state permainan ini.', 'Kunjungi Kebun di Lahan Kiri untuk mengaktifkan petak.');
        continue;
      }
      const seedStock = getGardenSeedStock(state);
      const hasSeed = Object.values(seedStock).some((n) => n > 0);
      const hasPlanted = (Array.isArray(state.leftLotGarden.plots) ? state.leftLotGarden.plots : []).some((p) =>
        Boolean(p.crop)
      );
      if (!hasSeed && !hasPlanted) {
        push(
          'slow',
          'Belum ada bibit atau tanaman di petak Kebun KosKita.',
          'Beli bibit sayur di Kios Bibit & Tani Pasar RT 04 (07.00–17.00), cangkul petak, tanam, siram tiap hari, lalu panen.'
        );
      }
      continue;
    }
    if (suffix === 'fishing') {
      if (!state.leftLotFishing) {
        push('slow', 'Danau Lahan Kiri belum aktif di state permainan ini.', 'Kunjungi Danau di Lahan Kiri untuk mulai memancing.');
        continue;
      }
      if (!hasOwnedFishingRod(state)) {
        push(
          'slow',
          'Belum punya Joran Pancing — memancing butuh Joran Pemula dulu.',
          'Beli Joran Pemula di Toko Pancing & Tas Pasar RT 04 (07.00–18.00), lalu mancing di Danau Lahan Kiri.'
        );
      }
      continue;
    }
    if (suffix === 'shipping' && !state.leftLotShippingBin) {
      push('slow', 'Kotak Kirim belum aktif di state permainan ini.', 'Buka Kotak Kirim di Lahan Kiri untuk menyetor hasil.');
      continue;
    }

    if (suffix === 'floor2') {
      const missing = missingListText(floor2MissingRequirements(state));
      if (missing) push('slow', `Lantai 2 belum bisa dibeli: ${missing}.`, 'Selesaikan syaratnya di HP → Renovasi → Ekspansi atau Pasar RT 04 → Toko Cat, Dekor & Material.');
      continue;
    }
    if (suffix === 'blokb') {
      const missing = missingListText(blockBMissingRequirements(state));
      if (missing) push('slow', `Lahan Blok B belum bisa dibeli: ${missing}.`, 'Penuhi kamar 201–203 dulu (isi & lengkapi 5 pokok).');
      continue;
    }
    if (suffix === 'laundry') {
      const missing = [...(state.upgrades.lahan_baru ? [] : ['beli Lahan Blok B dulu']), ...kosGuardMissingRequirements(state)];
      if (missing.length > 0) {
        push('slow', `Laundry Kiloan belum bisa dibuka: ${missing.join(', ')}.`, 'Penuhi kamar 301–303 & rekrut Kang Ujang di HP → Staf Kos.');
      }
      continue;
    }
    if (suffix === 'b2') {
      const missing = missingListText(blockBFloor2MissingRequirements(state));
      if (missing) push('slow', `Lantai 2 Blok B belum bisa dibangun: ${missing}.`, 'Isi & lengkapi kamar 301–303 dulu.');
      continue;
    }
    if (suffix === 'kolam' && !state.upgrades.lahan_baru) {
      push('slow', 'Kolam Koi Mewah butuh Lahan Blok B.', 'Beli Lahan Blok B dulu (Level 20).');
      continue;
    }
    if (suffix === 'premium') {
      if (chapter.id === 80 || chapter.id === 100) {
        const owned = PREMIUM_FACILITY_IDS.filter((id) => Boolean(state.upgrades[id])).length;
        if (owned < PREMIUM_FACILITY_IDS.length) {
          push(
            'slow',
            `Fasilitas premium baru ${owned}/${PREMIUM_FACILITY_IDS.length} terpasang.`,
            'Lengkapi Fasad Mewah, Kolam Koi, Laundry Premium, Lantai 2, & Blok B.'
          );
        }
        continue;
      }
      const missing = missingListText(laundryMewahMissingRequirements(state));
      if (missing) push('slow', `Laundry Premium belum bisa diupgrade: ${missing}.`, 'Rekrut Mbak Rini & layani minimal 10 pelanggan.');
      continue;
    }
    if (suffix === 'fasad' || suffix === 'fasad_mewah') {
      const missing = missingListText(fasadMewahMissingRequirements(state));
      if (missing) push('slow', `Fasad Mewah belum bisa dipasang: ${missing}.`, 'Bangun Lantai 2 & isi kamar 201–203 dulu, lalu pasang di HP → Renovasi → Cat & Fasad atau Pasar RT 04 → Toko Cat, Dekor & Material.');
      continue;
    }
    if (suffix === 'staff' && state.sideBusiness !== 'laundry') {
      push('slow', 'Misi ini butuh Mbak Rini, yang hanya bisa direkrut setelah Laundry dibuka.', 'Buka Usaha Laundry Kiloan dulu (Level 30).');
      continue;
    }
  }

  return out;
}

/** Ada minimal 1 misi yang mustahil selesai pada kondisi sekarang. */
export function hasBlockingMission(state: GameState, chapter: StoryChapter): boolean {
  return findChapterBlockers(state, chapter).some((b) => b.severity === 'blocked');
}
