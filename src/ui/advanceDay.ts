// Siklus ganti hari (`advanceToNextDay`): ringkasan usaha sampingan, biaya
// operasional, penalti WiFi/tamu malam, titipan Ojol & Bu Dewi, cuaca & review,
// siklus tagihan/gaji/bunga 10 hari, moral & mogok staf, keausan furnitur,
// keputusan sewa tiap penghuni, keluhan, utang/bangkrut, sampai spawn calon
// penghuni. Dipecah per fase ke `src/ui/advanceDay/*`; ekspor publik, urutan,
// angka, & semua teksnya tetap identik.

import type { GameState, RoomState, TrashSpotState } from '../types.ts';
import { recordDailyReportSnapshot } from '../game/core/weeklyReport.ts';
import { growBackWeeds } from '../game/core/weedRegrow.ts';
import { ensureStoryProgress } from '../story/story.ts';
import {
  buildSeasonalNewspaperIfDue,
  markSeasonalNewspaperSeen,
  renderSeasonalNewspaperHtml,
} from '../story/socialLifeEvents.ts';
import { advanceDayClockAndStreak, settleSideBusinessAndOvernight } from './advanceDay/overnight.ts';
import { settleTenDayBillingAndStaff } from './advanceDay/tenDayBilling.ts';
import { settleTenantsAndRating } from './advanceDay/tenantRentDay.ts';
import { settleMorningSurprises } from './advanceDay/morningSurprises.ts';
import type { AdvanceDayCtx, AdvanceDayHost } from './advanceDay/types.ts';

export type { AdvanceDayHost, BankTxCategory, DayTenant } from './advanceDay/types.ts';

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
  settleSideBusinessAndOvernight(ctx);
  advanceDayClockAndStreak(ctx);
  settleTenDayBillingAndStaff(ctx);
  settleTenantsAndRating(ctx);
  settleMorningSurprises(ctx);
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
    markSeasonalNewspaperSeen(st, newspaper.seasonIndex);
    ctx.monthlyBillSummaryHtml = `${renderSeasonalNewspaperHtml(newspaper)}${ctx.monthlyBillSummaryHtml}`;
  }

  host.syncAndSave();
  if (ctx.bankruptcyTriggered) {
    host.openBankruptcyModal(ctx.bankruptcyTriggered);
    return;
  }
  host.openDaySummaryModal(events, ctx.monthlyBillSummaryHtml);
}
