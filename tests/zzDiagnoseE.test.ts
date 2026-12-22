// TEMPORARY DIAGNOSTIC (akan dihapus): jalankan ulang skenario tes regresi E-40
// sambil mencetak detail error ke stderr agar terlihat di log CI.
import { test } from 'node:test';
import type { GameState } from '../src/types.ts';
import { createDefaultUpgrades, createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from '../src/game/save/saveSlots.ts';
import { runUnlockAllForTesting, type TestModeUnlockHost } from '../src/game/testModeUnlock.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import { renderKosThemeApp, renderRenovasiApp, renderShopTab, renderStaffApp } from '../src/ui/phone/shopTab.ts';
import { renderBillingTab } from '../src/ui/phone/billingTab.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderReportTab } from '../src/ui/phone/reportTab.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { renderFinanceTab } from '../src/ui/phone/financeTab.ts';
import { renderMapTab } from '../src/ui/phone/mapTab.ts';
import { renderWeatherApp } from '../src/ui/phone/weatherTab.ts';
import { renderWhatsAppTab } from '../src/ui/phone/whatsAppTab.ts';
import { renderRivalTab } from '../src/ui/phone/rivalTab.ts';
import { renderBusiness, renderGuide, renderNotices } from '../src/ui/phone/hubViews.ts';
import { renderTenantLifeCard } from '../src/ui/phone/tenantLifeCard.ts';
import { renderActionRecommendationsCard } from '../src/ui/phone/actionRecommendationsCard.ts';
import { renderQuickActionsCard } from '../src/ui/phone/quickActionsCard.ts';
import { renderRoomBatchCard } from '../src/ui/phone/roomBatchCard.ts';
import { CASH_FORECAST_MAX_DAYS, forecastCashFlow } from '../src/game/economy/cashFlowForecast.ts';
import { buildInvestmentPaybackAudit } from '../src/game/economy/investmentPaybackAudit.ts';
import { buildCashRecoveryPlan } from '../src/game/economy/cashRecoveryPlan.ts';
import { evaluateSideBusinessEarnings, evaluateWealthUsage } from '../src/game/economy/economyWealthAudit.ts';
import { buildPostTutorialObjectives, evaluateFirst30Minutes } from '../src/game/core/firstSessionAudit.ts';
import { evaluateDailyRepetition, evaluateLongTermConsequences, evaluateRentWaitingActivities } from '../src/game/core/playLoopAudit.ts';
import { evaluateContextualEvents } from '../src/game/core/contextualEvents.ts';
import { evaluateLateGameActivities, evaluateLevelUnlockPacing, evaluatePostMaxAchievements } from '../src/game/core/lateGameProgressAudit.ts';
import { evaluateTenantPersonality } from '../src/game/tenant/tenantPersonality.ts';
import { evaluateTenantMemory, evaluateTenantStayReasons } from '../src/game/tenant/tenantMemory.ts';
import { evaluateAlumniRelations, evaluateTenantStories } from '../src/game/tenant/tenantStoryAudit.ts';
import { evaluateComplaintVariety, evaluateContractNegotiations, evaluateDramaVariety, evaluateTenantInteractions } from '../src/game/tenant/tenantSocialAudit.ts';
import { getActionRecommendations } from '../src/game/core/actionRecommendations.ts';
import { buildDayChangeMoneyReport } from '../src/game/economy/dayChangeMoneyReport.ts';
import { compareGlobalUpgrade } from '../src/game/economy/upgradeComparison.ts';
import { buildRoomBatchOverview } from '../src/game/economy/roomBatchManager.ts';
import { getQuickActions } from '../src/game/core/quickActions.ts';
import { classifyNotificationAction } from '../src/ui/notifications/notificationActions.ts';

function diag(msg: string): void {
  console.error(`[DIAG-E] ${msg}`);
}

function errText(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}\n${err.stack ?? ''}`;
  return String(err);
}

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

function makeUnlockHost(st: GameState): TestModeUnlockHost {
  const risk = st.risk ?? { loanBalance: 0 };
  st.risk = risk;
  return {
    state: st,
    ensureRisk: () => risk,
    ensureRoomsAligned: () => {},
    getAvailableRoomRents: () => [500_000, 600_000, 700_000],
    getExistingTenantNames: () => st.rooms.map((r) => r.tenant?.name).filter((n): n is string => Boolean(n)),
    pushWaComplaint: () => {},
    spawnLaundryCustomer: () => {},
    syncAndSave: () => {},
    toast: () => {},
  };
}

function findNonFinitePath(value: unknown, path = 'root', depth = 0): string | null {
  if (depth > 8) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path}=${value}`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findNonFinitePath(value[i], `${path}[${i}]`, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      const hit = findNonFinitePath(item, `${path}.${key}`, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

test('DIAG E-40 (sementara)', () => {
  let st: GameState | null = null;
  try {
    st = createInitialState('normal');
    diag('initial state ok');
    runUnlockAllForTesting(makeUnlockHost(st), 'all-full');
    diag(`unlock all-full ok: rooms=${st.rooms.length} tenants=${st.rooms.filter((r) => r.tenant).length}`);
    st.upgrades = createDefaultUpgrades(true, { laundry_mewah: true });
    st.testMode = false;
    st.money = 25_000_000;
    st.rating = 5;
    st.day = 120;
    st.timeOfDay = 10.5;
    st.wifiBroken = false;
    const sp = ensureStoryProgress(st);
    sp.prologueSeen = true;
    sp.claimedChapters = [1, 2, 3];
    diag(`build full-feature ok: upgrades.laundry_mewah=${st.upgrades.laundry_mewah} sideBusiness=${st.sideBusiness}`);
  } catch (err) {
    diag(`BUILD THREW: ${errText(err)}`);
  }

  if (st) {
    // Phase 1
    try {
      const raw = JSON.stringify(st);
      diag(`JSON len=${raw.length}`);
      const restored = migrateSave(raw);
      diag(`migrateSave -> ${restored ? 'ok' : 'null'}`);
      if (restored) {
        diag(
          `restored rooms=${restored.rooms.length} tenants=${restored.rooms.filter((r) => r.tenant).length} ` +
            `money=${restored.money} day=${restored.day} side=${restored.sideBusiness} ` +
            `lahan=${restored.upgrades.lahan_baru} lift=${restored.upgrades.lift} ` +
            `claimed=${JSON.stringify(restored.story?.claimedChapters)}`
        );
      }
      const storage = makeMemoryStorage();
      storage.setItem(SAVE_KEY, raw);
      const saved = saveToSlot(storage, 2, 4242, 'Regresi E-40');
      diag(`saveToSlot=${saved}`);
      const slots = listSaveSlots(storage);
      diag(`listSaveSlots[1]=${JSON.stringify(slots[1])}`);
      const slotRaw = readSlot(storage, 2);
      diag(`slotRaw=${slotRaw ? 'ada(' + slotRaw.length + ')' : 'null'}`);
      const fromSlot = slotRaw ? migrateSave(slotRaw) : null;
      diag(`fromSlot=${fromSlot ? 'rooms=' + fromSlot.rooms.length + ' money=' + fromSlot.money : 'null'}`);
      deleteSlot(storage, 2);
      diag(`after delete readSlot=${readSlot(storage, 2) === null ? 'null' : 'ada'}`);
    } catch (err) {
      diag(`PHASE1 THREW: ${errText(err)}`);
    }

    // Phase 3
    const views = { shopCategory: 'furnitur' as const, shopRoomIdx: 0, renovasiFilter: 'all' as const, showShopGuide: false };
    const cases: Array<[string, () => string]> = [
      ['home', () => renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false })],
      ['rooms', () => renderRoomsTab(st)],
      ['shop-furnitur', () => renderShopTab(st, views)],
      ['shop-dekor', () => renderShopTab(st, { ...views, shopCategory: 'dekor_cat' })],
      ['renovasi', () => renderRenovasiApp(st, views)],
      ['staf', () => renderStaffApp(st)],
      ['tema-kos', () => renderKosThemeApp(st)],
      ['billing', () => renderBillingTab(st, 'all')],
      ['bank', () => renderBankTab(st, { bankTab: 'ringkasan', showInstallmentForm: false })],
      ['tugas', () => renderTasksTab(st)],
      ['laporan', () => renderReportTab(st, { weekOffset: 0, selectedDay: null })],
      ['kalender', () => renderCalendarTab(st, null).html],
      ['keuangan', () => renderFinanceTab(st)],
      ['peta', () => renderMapTab(st)],
      ['cuaca', () => renderWeatherApp(st)],
      ['usaha', () => renderBusiness(st)],
      ['panduan', () => renderGuide()],
      ['notifikasi', () => renderNotices([])],
      ['rival', () => renderRivalTab(st, { rivalTab: 'rival', rivalAchTab: 'active' })],
      ['wa', () => renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false }).html],
      ['kartu-penghuni', () => renderTenantLifeCard(st)],
      ['kartu-rekomendasi', () => renderActionRecommendationsCard(st)],
      ['kartu-aksi-cepat', () => renderQuickActionsCard(st)],
      ['kartu-semua-kamar', () => renderRoomBatchCard(st)],
    ];
    for (const [name, run] of cases) {
      try {
        const html = run();
        const nanIdx = html.indexOf('NaN');
        diag(
          `screen ${name}: len=${html.length}${nanIdx >= 0 ? ` NaN@${nanIdx}: "${html.slice(Math.max(0, nanIdx - 70), nanIdx + 30).replace(/\s+/g, ' ')}"` : ''}`
        );
      } catch (err) {
        diag(`screen ${name} THREW: ${errText(err)}`);
      }
    }

    // Phase 5
    const audits: Array<[string, () => unknown]> = [
      ['A_forecast', () => forecastCashFlow(st, CASH_FORECAST_MAX_DAYS)],
      ['A_investment', () => buildInvestmentPaybackAudit(st)],
      ['A_recovery', () => buildCashRecoveryPlan(st)],
      ['A_sideBusiness', () => evaluateSideBusinessEarnings(st)],
      ['A_wealth', () => evaluateWealthUsage(st)],
      ['B_first30', () => evaluateFirst30Minutes(st)],
      ['B_postTutorial', () => buildPostTutorialObjectives(st)],
      ['B_daily', () => evaluateDailyRepetition(st)],
      ['B_contextual', () => evaluateContextualEvents(st)],
      ['B_longTerm', () => evaluateLongTermConsequences(st)],
      ['B_waiting', () => evaluateRentWaitingActivities(st)],
      ['B_levelPacing', () => evaluateLevelUnlockPacing(st)],
      ['B_lateGame', () => evaluateLateGameActivities(st)],
      ['B_postMax', () => evaluatePostMaxAchievements(st)],
      ['C_personality', () => evaluateTenantPersonality(st)],
      ['C_memory', () => evaluateTenantMemory(st)],
      ['C_stayReasons', () => evaluateTenantStayReasons(st)],
      ['C_interactions', () => evaluateTenantInteractions(st)],
      ['C_complaints', () => evaluateComplaintVariety(st)],
      ['C_negotiations', () => evaluateContractNegotiations(st)],
      ['C_drama', () => evaluateDramaVariety(st)],
      ['C_stories', () => evaluateTenantStories(st)],
      ['C_alumni', () => evaluateAlumniRelations(st)],
      ['D_recommendations', () => getActionRecommendations(st)],
      ['D_moneyReport', () => buildDayChangeMoneyReport(st, st.day)],
      ['D_upgradeCompare', () => compareGlobalUpgrade(st, 'lantai_2')],
      ['D_roomBatch', () => buildRoomBatchOverview(st)],
      ['D_quickActions', () => getQuickActions(st)],
      ['D_notificationAction', () => classifyNotificationAction('peringatan', 'Kipas Kamar 102 tinggal 35%')],
    ];
    for (const [name, run] of audits) {
      try {
        const value = run();
        const bad = findNonFinitePath(value);
        diag(`audit ${name}: ${bad ? 'NONFINITE ' + bad : 'ok'}`);
      } catch (err) {
        diag(`audit ${name} THREW: ${errText(err)}`);
      }
    }
    try {
      const overview = buildRoomBatchOverview(st);
      diag(`overview total=${overview.total} occupied=${overview.occupied} empty=${overview.empty} needsBed=${overview.needsBed}`);
      const money = buildDayChangeMoneyReport(st, 1);
      diag(`moneyReport day1 txCount=${money.txCount}`);
    } catch (err) {
      diag(`tail THREW: ${errText(err)}`);
    }
  }
});
