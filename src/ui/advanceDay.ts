// Siklus ganti hari (`advanceToNextDay`): ringkasan usaha sampingan, biaya
// operasional, penalti WiFi/tamu malam, titipan Ojol & Bu Dewi, cuaca & review,
// siklus tagihan/gaji/bunga 10 hari, moral & mogok staf, keausan furnitur,
// keputusan sewa tiap penghuni, keluhan, utang/bangkrut, sampai spawn calon
// penghuni. Dipecah per fase ke `src/ui/advanceDay/*`; ekspor publik, urutan,
// angka, & semua teksnya tetap identik.

import type { GameState, RoomState, TrashSpotState } from '../types.ts';
import { closeSomadDay, somadView } from '../story/somad.ts';
import { recordDailyReportSnapshot } from '../game/core/weeklyReport.ts';
import { growBackWeeds } from '../game/core/weedRegrow.ts';
import { ensureStoryProgress } from '../story/story.ts';
import {
  buildSeasonalNewspaperIfDue,
  markSeasonalNewspaperSeen,
  renderSeasonalNewspaperHtml,
} from '../story/socialLifeEvents.ts';
import { tickEndgameService } from '../game/core/endgameService.ts';
import { advanceDayClockAndStreak, settleSideBusinessAndOvernight } from './advanceDay/overnight.ts';
import { settleTenDayBillingAndStaff } from './advanceDay/tenDayBilling.ts';
import { settleTenantsAndRating } from './advanceDay/tenantRentDay.ts';
import { settleMorningSurprises } from './advanceDay/morningSurprises.ts';
import type { AdvanceDayCtx, AdvanceDayHost } from './advanceDay/types.ts';

export type { AdvanceDayHost, BankTxCategory, DayTenant } from './advanceDay/types.ts';
export type { AdvanceDayCtx } from './advanceDay/types.ts';

/** Ganti hari: semua efek pagi, tagihan, staf, penghuni, & calon penghuni baru. */
export function advanceToNextDay(host: AdvanceDayHost): void {
  const st: GameState = host.currentState();
  const rooms: RoomState[] = st.rooms;
  const trashSpots: TrashSpotState[] = st.trashSpots;
  const events: string[] = [];
  const risk = host.ensureRisk();
  const sp = ensureStoryProgress(st);
  host.saveChapterCheckpoint();
  // Simpan ringkasan hari yang berakhir untuk Laporan Mingguan di HP.
  recordDailyReportSnapshot(st);

  // Reset daily satisfaction delta trackers before computing today's changes
  rooms.forEach((r) => {
    if (r.tenant) r.tenant.lastSatisfactionDelta = 0;
  });

  const ctx: AdvanceDayCtx = {
    host,
    st,
    rooms,
    trashSpots,
    events,
    risk,
    sp,
    monthlyBillSummaryHtml: '',
    bankruptcyTriggered: null,
    occupiedCount: 0,
  };
  // Tiap fase dijalankan terpisah oleh `runAdvanceDayPhase` supaya frame tidak terblok
  // saat kos sudah besar (12 kamar + laundry + warung + 2 blok).
  for (let phase = 0; phase < ADVANCE_DAY_PHASE_COUNT; phase++) {
    runAdvanceDayPhase(phase, ctx);
  }
  finishAdvanceDay(ctx);
}

/** Jumlah fase pergantian hari (dipakai pemanggil bertahap di `main.ts`). */
export const ADVANCE_DAY_PHASE_COUNT = 5;

/**
 * Jalankan satu fase pergantian hari. Aman dipanggil terpisah antar-frame:
 * fase 0 harus jalan paling dulu, lalu 1, 2, 3, 4 berurutan.
 */
export function runAdvanceDayPhase(phase: number, ctx: AdvanceDayCtx): void {
  switch (phase) {
    case 0:
      ctx.somadResult = closeSomadDay(ctx.st);
      settleSideBusinessAndOvernight(ctx);
      break;
    case 1:
      advanceDayClockAndStreak(ctx);
      break;
    case 2:
      settleTenDayBillingAndStaff(ctx);
      break;
    case 3:
      settleTenantsAndRating(ctx);
      break;
    case 4:
      settleMorningSurprises(ctx);
      break;
    default:
      break;
  }
}

/** Fase penutup: rumput liar, koran musiman, simpan, lalu modal ringkasan/bangkrut. */
export function finishAdvanceDay(ctx: AdvanceDayCtx): void {
  const { host, st, events } = ctx;
  // Rumput liar yang dicabut beberapa hari lalu tumbuh lagi (jarang, tidak tiap hari).
  const regrownWeeds = growBackWeeds(st);
  if (regrownWeeds.length > 0) {
    events.push(
      `🌿 ${regrownWeeds.length} rumpun rumput liar tumbuh lagi di halaman — sempat dicabut beberapa hari lalu.`
    );
  }

  // #43 Koran RT 04 Akhir Musim: terbit 1 halaman tiap ganti musim berisi rekor pribadi & tajuk Rival Somad
  const newspaper = buildSeasonalNewspaperIfDue(st);
  if (newspaper) {
    markSeasonalNewspaperSeen(st, newspaper.seasonIndex, newspaper);
    ctx.monthlyBillSummaryHtml = `${renderSeasonalNewspaperHtml(newspaper)}${ctx.monthlyBillSummaryHtml}`;
  }

  const result = ctx.somadResult;
  if (result) {
    if (result.rating) host.clampRating(result.rating, 'satisfaction');
    if (result.happiness) {
      for (const room of st.rooms) if (room.tenant) host.adjustTenantSatisfaction(room.tenant, result.happiness);
    }
    host.pushWaSimple(-1, result.message, { name: 'Juragan Somad', role: 'Kos Melati' });
    events.push('Somad · ' + result.message);
  } else if ((st.day - 4) % 5 === 0 && somadView(st)?.canStart) {
    events.push('Somad mengajak tanding atau kerja bakti. Buka HP → Prestasi → Rival.');
  }
  const serviceEvent = tickEndgameService(st);
  if (serviceEvent) events.push(serviceEvent);
  host.syncAndSave();
  if (ctx.bankruptcyTriggered) {
    host.openBankruptcyModal(ctx.bankruptcyTriggered);
    return;
  }
  host.openDaySummaryModal(events, ctx.monthlyBillSummaryHtml);
}
