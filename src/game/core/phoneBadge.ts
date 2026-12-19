// Notifikasi badge merah HP Juragan: mencatat penyewa baru pindah masuk,
// tagihan jatuh tempo, dan keluhan yang belum dibuka pemain. Semua fungsi
// murni (tanpa DOM) dan hanya menulis angka, jadi aman dipanggil dari
// updateHUD maupun event tanpa alokasi di render loop.

import type { GameState, PhoneBadgeState } from '../../types.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { ensureStoryProgress } from '../../story/story.ts';

export type PhoneBadgeKind = 'tenant' | 'due' | 'complaint';

const MAX_BADGE_COUNT = 99;

function ensureBadge(st: GameState): PhoneBadgeState {
  let b = st.phoneBadge;
  if (!b) {
    b = { tenant: 0, due: 0, complaint: 0, seenWa: 0, seenAch: 0 };
    st.phoneBadge = b;
  }
  return b;
}

/** Catat satu notifikasi baru supaya badge merah HP Juragan muncul & menghitung. */
export function pushPhoneBadge(st: GameState, kind: PhoneBadgeKind): void {
  const b = ensureBadge(st);
  const next = b[kind] + 1;
  b[kind] = next > MAX_BADGE_COUNT ? MAX_BADGE_COUNT : next;
}

/** Jumlah chat WA belum dibaca & prestasi siap klaim (tanpa alokasi array). */
function countAlertSources(st: GameState): { unreadWa: number; claimableAch: number } {
  let unreadWa = 0;
  const msgs = st.whatsappMessages;
  if (msgs) {
    for (let i = 0; i < msgs.length; i++) {
      if (!msgs[i].read) unreadWa++;
    }
  }
  const sp = ensureStoryProgress(st);
  const claimed = sp.claimedAchievements;
  let claimableAch = 0;
  for (let i = 0; i < ACHIEVEMENTS.length; i++) {
    const a = ACHIEVEMENTS[i];
    if (claimed && claimed.includes(a.id)) continue;
    if (a.isUnlocked(st)) claimableAch++;
  }
  return { unreadWa, claimableAch };
}

/**
 * Total angka badge merah di ikon HP Juragan: notifikasi baru (penyewa baru,
 * tagihan jatuh tempo, keluhan) + chat WA/prestasi yang belum terlihat sejak
 * HP terakhir dibuka. Nilai 0 berarti badge disembunyikan.
 */
export function computePhoneBadgeCount(st: GameState): number {
  const { unreadWa, claimableAch } = countAlertSources(st);
  const b = st.phoneBadge;
  // Save lama (belum punya field phoneBadge): tetap seperti badge sebelumnya.
  if (!b) return unreadWa + claimableAch;
  const newWa = unreadWa > b.seenWa ? unreadWa - b.seenWa : 0;
  const newAch = claimableAch > b.seenAch ? claimableAch - b.seenAch : 0;
  const total = b.tenant + b.due + b.complaint + newWa + newAch;
  return total > MAX_BADGE_COUNT ? MAX_BADGE_COUNT : total;
}

/** HP dibuka: semua notifikasi dianggap sudah dilihat sehingga badge hilang. */
export function clearPhoneBadge(st: GameState): boolean {
  const { unreadWa, claimableAch } = countAlertSources(st);
  const b = ensureBadge(st);
  const changed =
    b.tenant !== 0 ||
    b.due !== 0 ||
    b.complaint !== 0 ||
    b.seenWa !== unreadWa ||
    b.seenAch !== claimableAch;
  if (!changed) return false;
  b.tenant = 0;
  b.due = 0;
  b.complaint = 0;
  b.seenWa = unreadWa;
  b.seenAch = claimableAch;
  return true;
}

/**
 * Chat WA dibaca / prestasi diklaim: turunkan penanda "sudah dilihat" ke
 * jumlah sekarang supaya notifikasi baru berikutnya tetap muncul di badge.
 */
export function syncPhoneBadgeSeen(st: GameState): void {
  const b = st.phoneBadge;
  if (!b) return;
  const { unreadWa, claimableAch } = countAlertSources(st);
  if (unreadWa < b.seenWa) b.seenWa = unreadWa;
  if (claimableAch < b.seenAch) b.seenAch = claimableAch;
}
