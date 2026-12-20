// Saran target besok pagi & teka-teki malam (cliffhanger) untuk HUD/HP Juragan.
// Dipindah dari `story.ts` supaya teksnya bisa diedit tanpa membuka logika chapter.

import type { GameState } from '../types';
import { ECONOMY_CONFIG } from '../data/economyConfig.ts';
import { CHARACTER_ARCS } from './arcs.ts';
import { getUpcomingFestivalTomorrow } from './events.ts';
import {
  getCurrentPlayerLevel,
  getRivalStats,
  pickNextNamedArcForChapter,
  STORY_CHAPTERS,
} from './story.ts';

export function getTomorrowTargets(state: GameState): string[] {
  const targets: string[] = [];
  const risk = state.risk;
  if (risk?.emergencyRescueStartDay) {
    const left = Math.max(0, ECONOMY_CONFIG.ratingTiers.emergencyRescueDays - (state.day - risk.emergencyRescueStartDay));
    targets.push(`DARURAT (${left} hari lagi): Naikkan Rating minimal ke ★${ECONOMY_CONFIG.ratingTiers.emergencyTargetRating.toFixed(1)} untuk "Selamatkan Nama Kos"!`);
  }
  if (risk?.criticalDebtStartDay) {
    const left = Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (state.day - risk.criticalDebtStartDay));
    targets.push(`KRITIS UTANG (${left} hari lagi): Lunasi utang / saldo minus agar kos tidak disita!`);
  }
  const lateRoom = state.rooms.find((r) => r.tenant && (r.tenant.rentStatus === 'late' || r.tenant.rentStatus === 'due'));
  if (lateRoom?.tenant) {
    targets.push(`Tagih sewa Kamar ${lateRoom.id} (${lateRoom.tenant.name}) — pilih cara menagih dengan bijak.`);
  }
  const brokenFurn = state.rooms.find((r) =>
    r.furnitureCondition && Object.entries(r.furnitureCondition).some(([k, v]) => r.furniture[k as keyof typeof r.furniture] && (v ?? 100) < ECONOMY_CONFIG.maintenance.brokenThreshold)
  );
  if (brokenFurn) {
    targets.push(`Servis barang rusak di Kamar ${brokenFurn.id} agar kepuasan penghuni tidak terus turun.`);
  }
  const arcTenant = state.rooms.find((r) => r.tenant?.storyArcId && !r.tenant.storyArcDone && !r.tenant.storyArcFailed);
  if (arcTenant?.tenant) {
    targets.push(`Ajak ngobrol ${arcTenant.tenant.name} (Kamar ${arcTenant.id}) untuk lanjutkan cerita pribadinya.`);
  }
  const dirtyCount = state.trashSpots.filter((t) => t.active).length;
  if (dirtyCount > 0 && targets.length < 3) {
    targets.push(`Bersihkan ${dirtyCount} titik sampah agar kebersihan & rating terjaga.`);
  }
  if (targets.length === 0) {
    const lvl = getCurrentPlayerLevel(state);
    const ch = STORY_CHAPTERS.find((c) => c.id === lvl) ?? STORY_CHAPTERS[0];
    const pendingMission = ch?.missions.find((m) => !m.isDone(state));
    if (pendingMission) targets.push(`Misi ${ch.title}: ${pendingMission.label}`);
  }
  return targets.slice(0, 3);
}

export function getNightCliffhanger(state: GameState): string {
  // Check if any named tenant is about to trigger their next arc step tomorrow
  for (const r of state.rooms) {
    const t = r.tenant;
    if (!t || !t.storyArcId || t.storyArcDone || t.storyArcFailed) continue;
    const step = (t.storyArcStep ?? 0) + 1;
    const def = CHARACTER_ARCS[t.storyArcId];
    const stepDef = def?.steps[step - 1];
    if (stepDef && t.daysStayed + 1 >= stepDef.minDaysStayed) {
      return `Besok ${t.name} (Kamar ${r.id}) kelihatannya mau ngomong sesuatu yang penting...`;
    }
  }
  const tomorrowFestival = getUpcomingFestivalTomorrow(state.day);
  if (tomorrowFestival) {
    return tomorrowFestival.tomorrowHint;
  }
  if (state.day % 10 === 0) {
    return 'Besok hari tagihan 10 harian! Tagihan listrik, air, iuran RT, & gaji staf siap jatuh tempo...';
  }
  const rival = getRivalStats(state);
  if (rival.kosMelatiActive && !rival.bought && !rival.isWinning) {
    return 'Dari seberang jalan, Kos Melati terlihat memasang spanduk promo baru untuk besok...';
  }
  if (state.money < 150_000 && !state.testMode) {
    return 'Saldo kas mulai menipis. Besok harus cermat mengatur pengeluaran agar tidak minus...';
  }
  const nextArc = pickNextNamedArcForChapter(state);
  if (nextArc && state.rooms.some((r) => !r.tenant)) {
    return `Kabarnya besok ada calon penghuni spesial (${CHARACTER_ARCS[nextArc].name}) yang mau survei kamar...`;
  }
  return 'Suasana malam kampung mulai sepi... kira-kira kejutan apa yang menunggu besok pagi?';
}
