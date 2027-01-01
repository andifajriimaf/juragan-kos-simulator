// Ending cerita: ringkasan akhir, koleksi ending di HP, dan pencatatan ending pertama kali tercapai.
// Dipindah dari story.ts supaya teks & syarat ending bisa diedit tanpa membuka logika bab cerita.
// Outcome dihitung saat milestone, bukan di setiap autosave.

import type { GameState } from '../types';
import { endingPromiseCallback } from './introNarrative.ts';
import { ensureStoryProgress, getRivalStats } from './story.ts';

export type EndingId = 'bangkrut' | 'kalah_rival' | 'sahabat' | 'emas' | 'bisnis' | 'seimbang';

export interface EndingSummary {
  id: EndingId;
  title: string;
  subtitle: string;
  body: string;
}

function getEndingOutcome(state: GameState): EndingSummary {
  const rep = state.reputation ?? 60;
  const sp = ensureStoryProgress(state);
  const arcsDone = state.story?.completedCharacterArcs?.length ?? 0;
  const arcsFailed = state.story?.failedCharacterArcs?.length ?? 0;
  const sideDone = sp.completedSideStories.length;
  const boughtMelati = Boolean(state.story?.kosMelatiBought);
  const rival = getRivalStats(state);

  // 1) Bangkrut / kos disita karena utang kritis
  if ((state.money < 0 && (state.risk?.loanBalance ?? 0) > 0) || state.risk?.criticalDebtStartDay) {
    return {
      id: 'bangkrut',
      title: 'Ending Pahit: Kos Terancam Disita',
      subtitle: 'Utang Mengancam Kelangsungan Kos',
      body: `Utang mulai mengancam ${state.kosName}. Selama gerbangnya masih terbuka, kamu punya kesempatan untuk menagih sewa dan menata kembali keuangan kos.`,
    };
  }

  // 2) Kalah dari Kos Melati
  if (rival.kosMelatiActive && !boughtMelati && !rival.isWinning && state.rating < 3.4) {
    return {
      id: 'kalah_rival',
      title: 'Ending Rival: Kalah dari Kos Melati',
      subtitle: 'Kos Melati Sedang Unggul',
      body: `Kali ini ${rival.rivalKosName} lebih unggul dari ${state.kosName}. Masih ada waktu untuk memperbaiki pelayanan dan membuat penghuni betah.`,
    };
  }

  // 3) Sahabat anak kos: semua cerita pribadi tuntas
  if (arcsDone >= 5 && sideDone >= 8) {
    return {
      id: 'sahabat',
      title: 'Ending Sahabat: Keluarga Besar Kos',
      subtitle: 'Kisah Penghuni dan Cerita Pribadi Tuntas',
      body: `Di ${state.kosName}, kamu menemani penghuni melewati ${arcsDone} kisah panjang dan ${sideDone} cerita pribadi. Bagi warga RT 04, kosmu sudah jadi rumah kedua${boughtMelati ? ', bahkan Kos Melati ikut jadi bagian keluarga besar ini' : ''}.`,
    };
  }

  // 4) Ending Emas
  if (rep >= 75 && arcsDone >= 3) {
    return {
      id: 'emas',
      title: 'Ending Emas: Juragan Panutan RT 04!',
      subtitle: 'Reputasi Tinggi · Dicintai Anak Kos & Warga',
      body: `Berkat perhatianmu pada penghuni, ${state.kosName} jadi rumah kedua yang dirindukan anak kos.${boughtMelati ? ' Kini Kos Melati juga kamu kelola.' : ''}`,
    };
  }

  // 5) Ending bisnis keras
  if ((rep < 40 || arcsFailed >= 3) && state.money >= 0 && state.totalEarned >= 5_000_000) {
    return {
      id: 'bisnis',
      title: 'Ending Bisnis: Taipan Kos Bertangan Besi',
      subtitle: 'Kaya Raya · Tegas Tanpa Kompromi',
      body: `Usaha ${state.kosName} berkembang pesat.${boughtMelati ? ' Kos Melati pun sudah kamu ambil alih.' : ''} Di balik angka yang terus naik, masih ada kepercayaan penghuni yang perlu kamu jaga.`,
    };
  }

  // 6) Ending seimbang
  return {
    id: 'seimbang',
    title: 'Ending Seimbang: Juragan Properti Sukses!',
    subtitle: 'Bisnis Lancar · Reputasi Terjaga',
    body: `Dari kos kumuh warisan, kamu berhasil membawa ${state.kosName} jadi kos idaman di RT 04${boughtMelati ? ' hingga mengambil alih Kos Melati' : ''}! Perjalananmu di kampung masih berlanjut.`,
  };
}

/** Janji prolog kembali di ending, tanpa mengubah urutan, syarat atau hadiah. */
export function getEndingSummary(state: GameState): EndingSummary {
  const summary = getEndingOutcome(state);
  if (!state.introNarrative) return summary;
  return { ...summary, body: summary.body + ' ' + endingPromiseCallback(summary.id, state.introNarrative.motivation) };
}

// ============================================================================
// KOLEKSI ENDING (ditampilkan di HP Juragan → Rival & Pencapaian)
// ============================================================================

export interface EndingCatalogEntry {
  id: EndingId;
  title: string;
  hint: string;
}

export const ENDING_CATALOG: EndingCatalogEntry[] = [
  { id: 'emas', title: 'Ending Emas: Juragan Panutan', hint: 'Reputasi ≥ 75 & 3 cerita pribadi selesai' },
  { id: 'seimbang', title: 'Ending Seimbang: Juragan Sukses', hint: 'Bisnis lancar & reputasi terjaga' },
  { id: 'bisnis', title: 'Ending Bisnis: Taipan Bertangan Besi', hint: 'Reputasi < 40 atau 3 arc gagal; kas tidak minus dan pendapatan ≥ Rp 5 juta' },
  { id: 'sahabat', title: 'Ending Sahabat: Keluarga Besar Kos', hint: '5 cerita arc & 8 cerita pribadi tuntas' },
  { id: 'kalah_rival', title: 'Ending Kalah Rival: Kos Melati Unggul', hint: 'Kos Melati unggul & Rating < 3,4' },
  { id: 'bangkrut', title: 'Ending Pahit: Krisis Utang', hint: 'Kas minus dengan utang menumpuk' },
];

export type EndingMilestone = 'rival' | 'epilogue' | 'bankruptcy';

/** Dipanggil hanya ketika modal ending nyata dibuka. Koleksi tetap unik. */
export function recordEndingAtMilestone(state: GameState, milestone: EndingMilestone): EndingId | null {
  if (state.testMode) return null;
  const sp = ensureStoryProgress(state);
  const history = (sp.endingHistory ??= []);
  if (history.some((entry) => entry.milestone === milestone)) return null;
  const id = milestone === 'bankruptcy' ? 'bangkrut' : getEndingSummary(state).id;
  history.push({ milestone, id, day: state.day, reputation: state.reputation ?? 60,
    arcsDone: sp.completedCharacterArcs?.length ?? 0, arcsFailed: sp.failedCharacterArcs?.length ?? 0,
    sideStories: sp.completedSideStories.length, money: state.money });
  const seen = (sp.seenEndings ??= []);
  if (seen.includes(id)) return null;
  seen.push(id);
  return id;
}

/** Kompatibilitas self-check lama; runtime memanggil milestone secara eksplisit. */
export function recordEndingIfNeeded(state: GameState): EndingId | null {
  const sp = ensureStoryProgress(state);
  if (sp.epilogueSeen) return recordEndingAtMilestone(state, 'epilogue');
  if (sp.endingSeen) return recordEndingAtMilestone(state, 'rival');
  return null;
}
