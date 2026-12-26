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
      title: 'Ending Pahit: Kos Disita Penagih Utang',
      subtitle: 'Kas Minus · Kepercayaan Warga Hilang',
      body: `Utang yang dibiarkan menumpuk akhirnya menenggelamkan ${state.kosName}. Kamar satu per satu kosong, dan papan nama kos akhirnya diturunkan. Pelajaran mahal: jaga kas, tagih sewa tepat waktu, dan jangan pakai rentenir untuk menutup utang.`,
    };
  }

  // 2) Kalah dari Kos Melati
  if (rival.kosMelatiActive && !boughtMelati && !rival.isWinning && state.rating < 3.4) {
    return {
      id: 'kalah_rival',
      title: 'Ending Rival: Kalah dari Kos Melati',
      subtitle: 'Anak Kos Berpindah Seberang Jalan',
      body: `Satu per satu penghuni ${state.kosName} pindah ke ${rival.rivalKosName} karena tarif dan pelayanan lebih menarik. Juragan Somad menang tanpa perlu sombong — kali ini kesabaran dan pelayanan yang menentukan.`,
    };
  }

  // 3) Sahabat anak kos: semua cerita pribadi tuntas
  if (arcsDone >= 5 && sideDone >= 8) {
    return {
      id: 'sahabat',
      title: 'Ending Sahabat: Keluarga Besar Kos',
      subtitle: '5 Arc & 8 Cerita Pribadi Tuntas',
      body: `${state.kosName} bukan cuma bisnis — anak-anak kos punya cerita yang tuntas: skripsi, wisuda, sampai Mbah Darmi dan cucu-cucunya. Warga RT 04 menyebut kosmu sebagai rumah kedua sejati${boughtMelati ? ', bahkan Kos Melati ikut jadi bagian keluarga besar ini' : ''}.`,
    };
  }

  // 4) Ending Emas
  if (rep >= 75 && arcsDone >= 3) {
    return {
      id: 'emas',
      title: 'Ending Emas: Juragan Panutan RT 04!',
      subtitle: 'Reputasi Tinggi · Dicintai Anak Kos & Warga',
      body: `Berkat kebijaksanaanmu, ${state.kosName} bukan cuma sukses besar${boughtMelati ? ' dan berhasil mengakuisisi Kos Melati' : ' mengalahkan Kos Melati'}, tapi juga jadi rumah kedua yang dirindukan semua anak kos!`,
    };
  }

  // 5) Ending bisnis keras
  if ((rep < 40 || arcsFailed >= 3) && state.money >= 0 && state.totalEarned >= 5_000_000) {
    return {
      id: 'bisnis',
      title: 'Ending Bisnis: Taipan Kos Bertangan Besi',
      subtitle: 'Kaya Raya · Tegas Tanpa Kompromi',
      body: `Kosanmu merajai bisnis properti RT 04 dan ${boughtMelati ? 'membeli Kos Melati' : 'menumbangkan saingan'}, meski warga mengenalmu sebagai juragan yang super ketat soal uang — beberapa anak kos pergi dengan cerita kurang enak.`,
    };
  }

  // 6) Ending seimbang
  return {
    id: 'seimbang',
    title: 'Ending Seimbang: Juragan Properti Sukses!',
    subtitle: 'Bisnis Lancar · Reputasi Terjaga',
    body: `Dari kos kumuh warisan, kamu berhasil membawa ${state.kosName} jadi kos idaman di RT 04${boughtMelati ? ' hingga mengambil alih Kos Melati' : ''}! Kamu tetap bisa lanjut bermain & ekspansi cabang baru.`,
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
  { id: 'bangkrut', title: 'Ending Bangkrut: Kos Disita', hint: 'Kas minus dengan utang menumpuk' },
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
