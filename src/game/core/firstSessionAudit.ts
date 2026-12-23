// Audit pengalaman 30 menit pertama (B-11) & tujuan setelah tutorial (B-12):
// - B-11: tonggak yang harus dirasakan pemain baru dalam 30 menit pertama
//   (perbaiki lampu → furnitur pertama → penghuni pertama → WA → aktivitas harian →
//   sewa pertama → klaim Bab 1) beserta langkah berikutnya.
// - B-12: tujuan utama yang jelas setelah tutorial selesai supaya pemain tidak
//   kehilangan arah ketika panduan Hari 1 sudah tidak muncul lagi.
// Murni tanpa DOM/Three.js; semua status dibaca dari state saat ini.

import type { GameState } from '../../types.ts';

export const FIRST_SESSION_TARGET_MINUTES = 30;

export type FirstSessionMilestoneId =
  | 'lamp'
  | 'furniture'
  | 'tenant'
  | 'wa'
  | 'daily'
  | 'rent'
  | 'chapter1';

export interface FirstSessionMilestone {
  readonly id: FirstSessionMilestoneId;
  readonly icon: string;
  readonly label: string;
  readonly hint: string;
  /** Perkiraan menit pemain baru saat tonggak ini seharusnya tercapai. */
  readonly targetMinute: number;
  readonly done: boolean;
}

export interface First30MinutesAudit {
  readonly milestones: readonly FirstSessionMilestone[];
  readonly doneCount: number;
  readonly total: number;
  readonly reachedMinute: number;
  readonly targetMinutes: number;
  readonly percent: number;
  readonly next: FirstSessionMilestone | null;
  readonly verdict: 'selesai' | 'on_track' | 'mulai' | 'terlambat';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

function totalFurnitureCount(state: GameState): number {
  let count = 0;
  for (const room of state.rooms ?? []) {
    const owned = Object.values(room.furniture ?? {});
    for (const ownedFlag of owned) if (ownedFlag) count += 1;
  }
  return count;
}

function hasFirstTenant(state: GameState): boolean {
  return (
    (state.tenantsServed ?? 0) > 0 ||
    (state.rooms ?? []).some((r) => Boolean(r.tenant))
  );
}

function hasFirstFurniturePurchase(state: GameState): boolean {
  if (totalFurnitureCount(state) >= 2) return true;
  return (state.rooms ?? []).some((r) => r.wallPaint && r.wallPaint !== 'krem');
}

/** B-11: evaluasi 7 tonggak pengalaman 30 menit pertama beserta langkah berikutnya. */
export function evaluateFirst30Minutes(state: GameState): First30MinutesAudit {
  const sp = state.story;
  const claimed = Array.isArray(sp?.claimedChapters) ? sp.claimedChapters : [];

  const broken = state.rooms?.find(room => room.lampBroken);
  const milestones: FirstSessionMilestone[] = [
    {
      id: 'lamp',
      icon: '💡',
      label: `Perbaiki lampu Kamar ${broken?.id ?? 103}`,
      hint: `Masuk ke Kamar ${broken?.id ?? 103} lalu ketuk saklar lampu yang rusak.`,
      targetMinute: 3,
      done: (state.rooms ?? []).every((r) => !r.lampBroken),
    },
    {
      id: 'furniture',
      icon: '🛋️',
      label: 'Beli furnitur pertama',
      hint: 'Buka HP → Toko Online → Furnitur, lalu beli Kipas/Poster untuk Kamar 102.',
      targetMinute: 6,
      done: hasFirstFurniturePurchase(state),
    },
    {
      id: 'tenant',
      icon: '🚪',
      label: 'Terima penghuni pertama',
      hint: 'Temui calon anak kos di gerbang, wawancara singkat, pilih kamar berkasur, lalu tentukan harga sewa.',
      targetMinute: 10,
      done: hasFirstTenant(state),
    },
    {
      id: 'wa',
      icon: '💬',
      label: 'Buka WhatsApp Juragan',
      hint: 'Buka HP → WhatsApp untuk membaca pesan, keluhan, & info paket anak kos.',
      targetMinute: 14,
      done: (sp?.waOpenedCount ?? 0) >= 1,
    },
    {
      id: 'daily',
      icon: '🧹',
      label: 'Coba aktivitas harian',
      hint: 'Sapu halaman pagi atau traktir kopi penghuni untuk bonus hadiah & rating.',
      targetMinute: 18,
      done: (sp?.dailyActivityCount ?? 0) >= 1,
    },
    {
      id: 'rent',
      icon: '💰',
      label: 'Terima sewa pertama',
      hint: 'Tagih sewa lewat WA atau tunggu jatuh tempo di HP → Tagihan; uang masuk ke m-Banking.',
      targetMinute: 24,
      done: (sp?.rentsCollectedCount ?? 0) >= 1,
    },
    {
      id: 'chapter1',
      icon: '🏆',
      label: 'Klaim Bab 1',
      hint: 'Selesaikan 5 misi Bab 1 lalu ketuk notifikasi klaim di HP → Tugas.',
      targetMinute: 30,
      done: claimed.includes(1),
    },
  ];

  let doneCount = 0;
  let reachedMinute = 0;
  let next: FirstSessionMilestone | null = null;
  for (const ms of milestones) {
    if (ms.done) {
      doneCount += 1;
      if (ms.targetMinute > reachedMinute) reachedMinute = ms.targetMinute;
    } else if (!next) {
      next = ms;
    }
  }
  const total = milestones.length;
  const percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  let verdict: First30MinutesAudit['verdict'];
  if (!next) verdict = 'selesai';
  else if (!hasFirstTenant(state) && state.day > 2) verdict = 'terlambat';
  else if (doneCount >= 3 || (state.day <= 1 && doneCount >= 1)) verdict = 'on_track';
  else verdict = 'mulai';

  const summary =
    doneCount === total
      ? `30 menit pertama tuntas: ${total}/${total} tonggak selesai (±${reachedMinute}/${FIRST_SESSION_TARGET_MINUTES} menit).`
      : `30 menit pertama: ${doneCount}/${total} tonggak selesai (±${reachedMinute}/${FIRST_SESSION_TARGET_MINUTES} menit)${next ? ` · berikutnya ${next.icon} ${next.label}` : ''}.`;

  let advice: string;
  if (next) {
    const prefix =
      verdict === 'terlambat'
        ? `Penghuni pertama belum masuk di Hari ${state.day} — kejar tonggak ini dulu: `
        : 'Langkah berikutnya: ';
    advice = `${prefix}${next.hint}`;
  } else {
    advice = `Semua tonggak 30 menit pertama sudah tuntas — lanjutkan ke tujuan setelah tutorial di kartu Tujuan Setelah Tutorial.`;
  }

  return {
    milestones,
    doneCount,
    total,
    reachedMinute,
    targetMinutes: FIRST_SESSION_TARGET_MINUTES,
    percent,
    next,
    verdict,
    summary,
    advice,
    key: `first30:${state.day}:${doneCount}:${reachedMinute}:${next?.id ?? 'x'}`,
  };
}

// ── B-12: tujuan pemain setelah tutorial selesai ─────────────────────────────

export interface PostTutorialGoal {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly detail: string;
  readonly menuHint: string;
  readonly done: boolean;
  readonly progress: string;
}

export interface PostTutorialObjectives {
  readonly visible: boolean;
  readonly headline: string;
  readonly primary: PostTutorialGoal | null;
  readonly goals: readonly PostTutorialGoal[];
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/**
 * B-12: daftar tujuan yang jelas setelah tutorial selesai (Bab 1 / penghuni
 * pertama tercapai). Mengembalikan target utama berikutnya + progres ringkas.
 */
export function buildPostTutorialObjectives(state: GameState): PostTutorialObjectives {
  const sp = state.story;
  const claimed = Array.isArray(sp?.claimedChapters) ? sp.claimedChapters : [];
  const occupied = (state.rooms ?? []).filter((r) => Boolean(r.tenant)).length;
  const tutorialDone =
    claimed.includes(1) || (state.tenantsServed ?? 0) > 0 || occupied > 0;
  const headline = '🎯 Tujuan Setelah Tutorial';

  if (!tutorialDone) {
    return {
      visible: false,
      headline,
      primary: null,
      goals: [],
      summary: 'Tujuan setelah tutorial muncul begitu Bab 1 atau penghuni pertama tercapai.',
      advice: 'Ikuti panduan Hari 1: rapikan halaman, perbaiki lampu, beli furnitur pertama, lalu sambut calon penghuni di gerbang.',
      key: `posttut:${state.day}:hidden`,
    };
  }

  const waOpened = (sp?.waOpenedCount ?? 0) >= 1;
  const complaintsResolved = (sp?.complaintsResolvedCount ?? 0) >= 1;
  const firstRent = (sp?.rentsCollectedCount ?? 0) >= 1;
  const sideBusinessOpen =
    claimed.length >= 4 ||
    state.sideBusiness === 'laundry' ||
    Boolean(state.leftLotGarden) ||
    Boolean(state.leftLotFishing);
  const ratingGoal = state.rating >= 3.2 || claimed.length >= 4;
  const expansionBuilt = Boolean(state.upgrades?.lantai_2 || state.upgrades?.lahan_baru);
  const chapter2Done = claimed.includes(2);

  const goals: PostTutorialGoal[] = [
    {
      id: 'tenant2',
      icon: '🚪',
      title: 'Tambah penghuni ke-2',
      detail: 'Pasang plang "TERIMA KOS", sebar promo di m-Banking, atau minta referensi penghuni puas biar calon penyewa berdatangan.',
      menuHint: 'HP → Kamar Kos / m-Banking',
      done: occupied >= 2 || claimed.length >= 3,
      progress: `${Math.min(2, Math.max(occupied, claimed.length >= 2 ? 2 : 0))}/2`,
    },
    {
      id: 'chapter2',
      icon: '📖',
      title: 'Selesaikan Bab 2: Juragan Ramah & Tanggap',
      detail: 'Penuhi 2 penghuni, buka WA, coba aktivitas harian, sapa 2 warga, & selesaikan 1 keluhan.',
      menuHint: 'HP → Tugas → Cerita utama',
      done: chapter2Done,
      progress: chapter2Done ? '1/1' : '0/1',
    },
    {
      id: 'first_rent',
      icon: '💰',
      title: 'Terima sewa pertama',
      detail: 'Tagih lewat WA atau tunggu jatuh tempo di HP → Tagihan; uang sewa masuk ke m-Banking.',
      menuHint: 'HP → Tagihan / WhatsApp',
      done: firstRent,
      progress: firstRent ? '1/1' : '0/1',
    },
    {
      id: 'wa_complaint',
      icon: '💬',
      title: 'Tangani keluhan pertama via WhatsApp',
      detail: 'Buka HP → WhatsApp, baca keluhan penghuni, lalu selesaikan perbaikannya.',
      menuHint: 'HP → WhatsApp',
      done: waOpened && complaintsResolved,
      progress: `${waOpened ? 1 : 0}/1 WA · ${complaintsResolved ? 1 : 0}/1 keluhan`,
    },
    {
      id: 'first_business',
      icon: '🌱',
      title: 'Buka usaha sampingan pertama',
      detail: 'Kebun & memancing di Lahan Kiri gratis; Laundry di Blok B butuh Kang Ujang & kamar 301–303 penuh.',
      menuHint: 'Lahan Kiri / HP → Usaha Saya',
      done: sideBusinessOpen,
      progress: sideBusinessOpen ? '1/1' : '0/1',
    },
    {
      id: 'rating32',
      icon: '⭐',
      title: 'Naikkan rating kos ke 3.2★',
      detail: 'Selesaikan keluhan, jaga kebersihan, & traktir kopi penghuni untuk menaikkan rating.',
      menuHint: 'HP → Tugas / Kamar Kos',
      done: ratingGoal,
      progress: `★${Number.isFinite(state.rating) ? state.rating.toFixed(1) : '0.0'}/3.2`,
    },
    {
      id: 'first_expansion',
      icon: '🏗️',
      title: 'Bangun ekspansi pertama (Lantai 2 / Blok B)',
      detail: 'Penuhi kamar 101–103 & lengkapi 5 kebutuhan pokok tiap kamar, lalu beli Lantai 2 di HP → Renovasi.',
      menuHint: 'HP → Renovasi',
      done: expansionBuilt,
      progress: expansionBuilt ? '1/1' : '0/1',
    },
  ];

  const remaining = goals.filter((g) => !g.done);
  const primary = remaining.length > 0 ? remaining[0] : null;
  const doneCount = goals.length - remaining.length;

  const summary = primary
    ? `Tujuan setelah tutorial: ${doneCount}/${goals.length} selesai · fokus berikutnya: ${primary.icon} ${primary.title}.`
    : `Semua ${goals.length} tujuan setelah tutorial selesai — lanjutkan bab cerita, target akhir, & usaha sampingan jangka panjang.`;

  const advice = primary
    ? `Fokus dulu ke ${primary.title} — ${primary.detail} (${primary.menuHint}).`
    : `Tujuan setelah tutorial sudah tuntas — buka HP → Tugas untuk target akhir & tantangan mingguan.`;

  return {
    visible: true,
    headline,
    primary,
    goals,
    summary,
    advice,
    key: `posttut:${state.day}:${claimed.length}:${primary?.id ?? 'done'}:${goals
      .map((g) => (g.done ? 1 : 0))
      .join('')}`,
  };
}
