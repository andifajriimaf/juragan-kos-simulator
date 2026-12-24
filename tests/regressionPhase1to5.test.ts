import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultUpgrades, createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from '../src/game/save/saveSlots.ts';
import { runUnlockAllForTesting, type TestModeUnlockHost } from '../src/game/testModeUnlock.ts';
import { runSelfChecks } from '../src/game/core/selfChecks.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { analyzeSoakSamples } from '../src/game/core/soakAudit.ts';
import { analyzeFrameTimes } from '../src/game/core/fpsStability.ts';
import { runLongRunAudit } from '../src/game/economy/longRunAudit.ts';

// Layar HP Juragan (Phase 3).
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import {
  renderKosThemeApp,
  renderRenovasiApp,
  renderShopTab,
  renderStaffApp,
} from '../src/ui/phone/shopTab.ts';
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

// Audit Bagian A (ekonomi).
import { CASH_FORECAST_MAX_DAYS, forecastCashFlow } from '../src/game/economy/cashFlowForecast.ts';
import { buildInvestmentPaybackAudit } from '../src/game/economy/investmentPaybackAudit.ts';
import { buildCashRecoveryPlan } from '../src/game/economy/cashRecoveryPlan.ts';
import { evaluateSideBusinessEarnings, evaluateWealthUsage } from '../src/game/economy/economyWealthAudit.ts';
// Audit Bagian B (progresi).
import { buildPostTutorialObjectives, evaluateFirst30Minutes } from '../src/game/core/firstSessionAudit.ts';
import {
  evaluateDailyRepetition,
  evaluateLongTermConsequences,
  evaluateRentWaitingActivities,
} from '../src/game/core/playLoopAudit.ts';
import { evaluateContextualEvents } from '../src/game/core/contextualEvents.ts';
import {
  evaluateLateGameActivities,
  evaluateLevelUnlockPacing,
  evaluatePostMaxAchievements,
} from '../src/game/core/lateGameProgressAudit.ts';
// Audit Bagian C (penghuni).
import { evaluateTenantPersonality } from '../src/game/tenant/tenantPersonality.ts';
import { evaluateTenantMemory, evaluateTenantStayReasons } from '../src/game/tenant/tenantMemory.ts';
import { evaluateAlumniRelations, evaluateTenantStories } from '../src/game/tenant/tenantStoryAudit.ts';
import {
  evaluateComplaintVariety,
  evaluateContractNegotiations,
  evaluateDramaVariety,
  evaluateTenantInteractions,
} from '../src/game/tenant/tenantSocialAudit.ts';
// Audit Bagian D (UI/UX).
import { getActionRecommendations } from '../src/game/core/actionRecommendations.ts';
import { buildDayChangeMoneyReport } from '../src/game/economy/dayChangeMoneyReport.ts';
import { compareGlobalUpgrade } from '../src/game/economy/upgradeComparison.ts';
import { buildRoomBatchOverview } from '../src/game/economy/roomBatchManager.ts';
import { getQuickActions } from '../src/game/core/quickActions.ts';
import { classifyNotificationAction } from '../src/ui/notifications/notificationActions.ts';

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

/** State "seluruh fitur aktif": 12 kamar penuh + semua upgrade + Laundry + semua usaha sampingan. */
function buildFullFeatureState(): GameState {
  const st = createInitialState('normal');
  runUnlockAllForTesting(makeUnlockHost(st), 'all-full');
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
  // Riwayat setoran awal agar layar bank/keuangan & rincian uang tidak kosong di state uji.
  st.bankHistory = [
    { id: 'tx_regresi_awal', day: 1, title: 'Modal Awal', amount: st.money, category: 'lainnya' },
  ];
  return st;
}

function hasNonFiniteNumber(value: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  if (typeof value === 'number') return !Number.isFinite(value);
  if (Array.isArray(value)) return value.some((item) => hasNonFiniteNumber(item, depth + 1));
  if (value && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) {
      if (hasNonFiniteNumber(item, depth + 1)) return true;
    }
  }
  return false;
}

test('E-40 Phase 1 (save): state seluruh fitur bertahan setelah migrasi, slot, & muat ulang', () => {
  const st = buildFullFeatureState();
  assert.equal(st.rooms.length, 12);
  assert.equal(st.rooms.filter((r) => r.tenant).length, 12);
  assert.equal(st.upgrades.laundry_mewah, true);
  assert.equal(st.upgrades.lift, true);
  assert.equal(st.sideBusiness, 'laundry');

  const raw = JSON.stringify(st);
  const restored = migrateSave(raw);
  assert.ok(restored);
  assert.equal(restored.rooms.length, 12);
  assert.equal(restored.rooms.filter((r) => r.tenant).length, 12);
  assert.equal(restored.upgrades.lahan_baru, true);
  assert.equal(restored.upgrades.lift, true);
  assert.equal(restored.money, st.money);
  assert.equal(restored.day, st.day);
  assert.equal(restored.sideBusiness, 'laundry');
  assert.equal(ensureStoryProgress(restored).claimedChapters.includes(3), true);

  const storage = makeMemoryStorage();
  storage.setItem(SAVE_KEY, raw);
  assert.equal(saveToSlot(storage, 2, 4242, 'Regresi E-40'), true);
  assert.equal(listSaveSlots(storage)[1]?.day, st.day);
  const slotRaw = readSlot(storage, 2);
  assert.ok(slotRaw);
  const fromSlot = migrateSave(slotRaw);
  assert.ok(fromSlot);
  assert.equal(fromSlot.rooms.length, 12);
  assert.equal(fromSlot.money, st.money);
  deleteSlot(storage, 2);
  assert.equal(readSlot(storage, 2), null);
});

test('E-40 Phase 2–4 (kesiapan, performa, & ekonomi): self-check, audit performa, & simulasi 3 tahun', () => {
  const checks = runSelfChecks();
  assert.ok(checks.length > 0);
  assert.deepEqual(
    checks.filter((c) => !c.pass),
    [],
    'Self-check inti harus lolos 100%'
  );

  // Audit performa (E-37/E-38) berjalan pada sampel sintetis tanpa error.
  const soak = analyzeSoakSamples([
    { elapsedMin: 0, heapMb: 110, geometries: 800, textures: 300, fps: 30 },
    { elapsedMin: 10, heapMb: 110.2, geometries: 801, textures: 299, fps: 30 },
    { elapsedMin: 20, heapMb: 109.9, geometries: 800, textures: 300, fps: 29 },
    { elapsedMin: 30, heapMb: 110.1, geometries: 800, textures: 300, fps: 30 },
    { elapsedMin: 40, heapMb: 110, geometries: 801, textures: 300, fps: 30 },
  ]);
  assert.equal(soak.leaked, false);
  const fps = analyzeFrameTimes(Array.from({ length: 120 }, () => 33.4), { targetFps: 30 });
  assert.equal(fps.verdict, 'halus');

  // Simulasi jangka panjang 3 tahun dengan semua fitur tetap aman & deterministik.
  const audit = runLongRunAudit(1095);
  assert.equal(audit.ok, true, audit.issues.join('; '));
  assert.equal(audit.days, 1095);
  assert.equal(audit.scenarios.length, 3);
  for (const row of audit.scenarios) {
    assert.equal(row.deterministic, true);
    assert.equal(row.bookkeeping, true);
    assert.equal(row.finite, true);
  }
});

test('E-40 Phase 3 (HP Juragan): semua layar merender state seluruh fitur tanpa NaN/error', () => {
  const st = buildFullFeatureState();
  // Kos aman tidak perlu kartu. Lampu rusak harus memunculkan tindakan untuk kamar itu.
  assert.equal(renderActionRecommendationsCard(st), '');
  // Aksi Cepat hanya berisi aksi kontekstual (paket, tagihan, deterjen); sapu/siram/kopi/servis
  // sudah dihapus dari Beranda HP. State seluruh fitur masih menyisakan "Tagih" karena ada
  // tagihan jatuh tempo, jadi yang dicek adalah aksi rutin tidak muncul (bukan kartu kosong).
  const quick = renderQuickActionsCard(st);
  assert.doesNotMatch(quick, /data-quick-action="(sweep|water|coffee|bulk_maintain)"/);
  assert.match(quick, /data-quick-action="chase_rent"/);
  st.rooms[0].lampBroken = true;
  assert.match(renderActionRecommendationsCard(st), /data-rec-id="broken_lamp"/);
  const screenView = { shopCategory: 'furnitur' as const, shopRoomIdx: 0, renovasiFilter: 'all' as const, showShopGuide: false };
  const screens: Array<[string, string]> = [
    ['home', renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false })],
    ['rooms', renderRoomsTab(st)],
    ['shop-furnitur', renderShopTab(st, screenView)],
    ['shop-dekor', renderShopTab(st, { ...screenView, shopCategory: 'dekor_cat' })],
    ['renovasi', renderRenovasiApp(st, screenView)],
    ['staf', renderStaffApp(st)],
    ['tema-kos', renderKosThemeApp(st)],
    ['billing', renderBillingTab(st, 'all')],
    ['bank', renderBankTab(st, { bankTab: 'ringkasan', showInstallmentForm: false })],
    ['tugas', renderTasksTab(st)],
    ['laporan', renderReportTab(st, { weekOffset: 0, selectedDay: null })],
    ['kalender', renderCalendarTab(st, null).html],
    ['keuangan', renderFinanceTab(st)],
    ['peta', renderMapTab(st)],
    ['cuaca', renderWeatherApp(st)],
    ['usaha', renderBusiness(st)],
    ['panduan', renderGuide()],
    ['notifikasi', renderNotices([])],
    ['rival', renderRivalTab(st, { rivalTab: 'rival', rivalAchTab: 'active' })],
    ['wa', renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false }).html],
    ['kartu-penghuni', renderTenantLifeCard(st)],
    ['kartu-rekomendasi', renderActionRecommendationsCard(st)],
    ['kartu-semua-kamar', renderRoomBatchCard(st)],
  ];
  for (const [name, html] of screens) {
    assert.equal(typeof html, 'string', `layar ${name} harus string`);
    assert.ok(html.length > 40, `layar ${name} kosong`);
    assert.equal(html.includes('NaN'), false, `layar ${name} memuat NaN`);
  }
});

test('E-40 Phase 5 (Bagian A–D): semua audit berjalan mulus pada state seluruh fitur', () => {
  const st = buildFullFeatureState();
  const audits: Record<string, unknown> = {
    A_forecast: forecastCashFlow(st, CASH_FORECAST_MAX_DAYS),
    A_investment: buildInvestmentPaybackAudit(st),
    A_recovery: buildCashRecoveryPlan(st),
    A_sideBusiness: evaluateSideBusinessEarnings(st),
    A_wealth: evaluateWealthUsage(st),
    B_first30: evaluateFirst30Minutes(st),
    B_postTutorial: buildPostTutorialObjectives(st),
    B_daily: evaluateDailyRepetition(st),
    B_contextual: evaluateContextualEvents(st),
    B_longTerm: evaluateLongTermConsequences(st),
    B_waiting: evaluateRentWaitingActivities(st),
    B_levelPacing: evaluateLevelUnlockPacing(st),
    B_lateGame: evaluateLateGameActivities(st),
    B_postMax: evaluatePostMaxAchievements(st),
    C_personality: evaluateTenantPersonality(st),
    C_memory: evaluateTenantMemory(st),
    C_stayReasons: evaluateTenantStayReasons(st),
    C_interactions: evaluateTenantInteractions(st),
    C_complaints: evaluateComplaintVariety(st),
    C_negotiations: evaluateContractNegotiations(st),
    C_drama: evaluateDramaVariety(st),
    C_stories: evaluateTenantStories(st),
    C_alumni: evaluateAlumniRelations(st),
    D_recommendations: getActionRecommendations(st),
    D_moneyReport: buildDayChangeMoneyReport(st, st.day),
    D_upgradeCompare: compareGlobalUpgrade(st, 'lantai_2'),
    D_roomBatch: buildRoomBatchOverview(st),
    D_quickActions: getQuickActions(st),
    D_notificationAction: classifyNotificationAction('peringatan', 'Kipas Kamar 102 tinggal 35%'),
  };
  for (const [name, value] of Object.entries(audits)) {
    assert.ok(value !== null && value !== undefined, `audit ${name} kosong`);
    assert.equal(hasNonFiniteNumber(value), false, `audit ${name} memuat angka tidak terhingga`);
  }

  // State 12 kamar penuh terbaca konsisten oleh audit kamar & rekomendasi.
  const overview = buildRoomBatchOverview(st);
  assert.equal(overview.total, 12);
  assert.equal(overview.occupied, 12);
  assert.equal(overview.empty, 0);
  assert.equal(overview.needsBed, 0);
  // Skenario all-full tidak mengisi riwayat bank. Uji juga filter hari laporan.
  st.bankHistory = [
    { id: 'e40-prev', day: st.day - 1, title: 'Biaya kemarin', amount: -15_000, category: 'lainnya' },
    { id: 'e40-now', day: st.day, title: 'Pemasukan hari ini', amount: 500_000, category: 'lainnya' },
  ];
  const money = buildDayChangeMoneyReport(st, st.day);
  assert.equal(money.txCount, 1);
  assert.equal(money.net, 500_000);
});
