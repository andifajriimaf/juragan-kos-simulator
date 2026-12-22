// TEMPORARY DIAGNOSTIC (akan dihapus): jalankan ulang skenario tes regresi E-40
// dan cetak HANYA masalah (exception/NaN/aset gagal) ke stderr agar muat di tail log CI.
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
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
import { runSelfChecks } from '../src/game/core/selfChecks.ts';
import { analyzeSoakSamples } from '../src/game/core/soakAudit.ts';
import { analyzeFrameTimes } from '../src/game/core/fpsStability.ts';
import { runLongRunAudit } from '../src/game/economy/longRunAudit.ts';

function errText(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

function clip(text: string): string {
  return text.replace(/\s+/g, ' ').slice(0, 180);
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
  const problems: string[] = [];
  const bad = (msg: string) => problems.push(clip(msg));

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

  // Pra-cek state
  if (st.rooms.length !== 12) bad(`pre rooms=${st.rooms.length}`);
  const startTenants = st.rooms.filter((r) => r.tenant).length;
  if (startTenants !== 12) bad(`pre tenants=${startTenants}`);
  if (!st.upgrades.laundry_mewah) bad('pre laundry_mewah=false');
  if (!st.upgrades.lift) bad('pre lift=false');
  if (st.sideBusiness !== 'laundry') bad(`pre sideBusiness=${st.sideBusiness}`);

  // Phase 1 (save)
  try {
    const raw = JSON.stringify(st);
    const restored = migrateSave(raw);
    if (!restored) bad('P1 migrateSave=null');
    else {
      if (restored.rooms.length !== 12) bad(`P1 restored rooms=${restored.rooms.length}`);
      const tCount = restored.rooms.filter((r) => r.tenant).length;
      if (tCount !== 12) bad(`P1 restored tenants=${tCount}`);
      if (!restored.upgrades.lahan_baru) bad('P1 restored lahan_baru=false');
      if (!restored.upgrades.lift) bad('P1 restored lift=false');
      if (restored.money !== st.money) bad(`P1 restored money=${restored.money} vs ${st.money}`);
      if (restored.day !== st.day) bad(`P1 restored day=${restored.day} vs ${st.day}`);
      if (restored.sideBusiness !== 'laundry') bad(`P1 restored sideBusiness=${restored.sideBusiness}`);
      const cc = ensureStoryProgress(restored).claimedChapters;
      if (!cc.includes(3)) bad(`P1 claimed=${JSON.stringify(cc)}`);
    }
    const storage = makeMemoryStorage();
    storage.setItem(SAVE_KEY, raw);
    if (!saveToSlot(storage, 2, 4242, 'Regresi E-40')) bad('P1 saveToSlot=false');
    const slots = listSaveSlots(storage);
    if (slots[1]?.day !== st.day) bad(`P1 listSaveSlots[1]=${JSON.stringify(slots[1])}`);
    const slotRaw = readSlot(storage, 2);
    const fromSlot = slotRaw ? migrateSave(slotRaw) : null;
    if (!fromSlot) bad('P1 fromSlot=null');
    else if (fromSlot.rooms.length !== 12 || fromSlot.money !== st.money) {
      bad(`P1 fromSlot rooms=${fromSlot.rooms.length} money=${fromSlot.money}`);
    }
    deleteSlot(storage, 2);
    if (readSlot(storage, 2) !== null) bad('P1 deleteSlot gagal');
  } catch (err) {
    bad(`P1 THREW ${errText(err)}`);
  }

  // Phase 3 (layar HP)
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
      if (typeof html !== 'string' || html.length <= 40) bad(`P3 screen ${name} len=${typeof html === 'string' ? html.length : 'bukan string'}`);
      const idx = html.indexOf('NaN');
      if (idx >= 0) bad(`P3 screen ${name} NaN: "${html.slice(Math.max(0, idx - 60), idx + 25)}"`);
    } catch (err) {
      bad(`P3 screen ${name} THREW ${errText(err)}`);
    }
  }

  // Phase 5 (audit A–D + cek akhir)
  const audits: Array<[string, () => unknown]> = [
    ['A_forecast', () => forecastCashFlow(st, CASH_FORECAST_MAX_DAYS)],
    ['A_investment', () => buildInvestmentPaybackAudit(st)],
    ['A_recovery', () => buildCashRecoveryPlan(st)],
    ['A_sideBusiness', () => evaluateSideBusinessEarnings(st)],
    ['A_wealth', () => evaluateWealthUsage(st)],
    ['B_first30', () => evaluateFirst30Minutes(st)],
    ['B_postTutorial', () => buildPostTutorialObjectives(st)],
    ['B_contextual', () => evaluateContextualEvents(st)],
    ['B_longTerm', () => evaluateLongTermConsequences(st)],
    ['B_waiting', () => evaluateRentWaitingActivities(st)],
    ['B_levelPacing', () => evaluateLevelUnlockPacing(st)],
    ['B_lateGame', () => evaluateLateGameActivities(st)],
    ['B_postMax', () => evaluatePostMaxAchievements(st)],
    ['C_memory', () => evaluateTenantMemory(st)],
    ['C_stayReasons', () => evaluateTenantStayReasons(st)],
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
      if (value === null || value === undefined) bad(`P5 audit ${name} kosong`);
      else {
        const badPath = findNonFinitePath(value);
        if (badPath) bad(`P5 audit ${name} NONFINITE ${badPath}`);
      }
    } catch (err) {
      bad(`P5 audit ${name} THREW ${errText(err)}`);
    }
  }
  try {
    const overview = buildRoomBatchOverview(st);
    if (overview.total !== 12 || overview.occupied !== 12 || overview.empty !== 0 || overview.needsBed !== 0) {
      bad(`P5 overview total=${overview.total} occupied=${overview.occupied} empty=${overview.empty} needsBed=${overview.needsBed}`);
    }
    const money = buildDayChangeMoneyReport(st, 1);
    if (!(money.txCount >= 1)) bad(`P5 moneyReport day1 txCount=${money.txCount}`);
  } catch (err) {
    bad(`P5 tail THREW ${errText(err)}`);
  }

  // Phase 2–4
  try {
    const checks = runSelfChecks();
    const failed = checks.filter((c) => !c.pass);
    if (failed.length > 0) bad(`P2 selfChecks failed=${failed.map((c) => c.name).join('|')}`);
    const soakDiag = analyzeSoakSamples([
      { elapsedMin: 0, heapMb: 110, geometries: 800, textures: 300, fps: 30 },
      { elapsedMin: 10, heapMb: 110.2, geometries: 801, textures: 299, fps: 30 },
      { elapsedMin: 20, heapMb: 109.9, geometries: 800, textures: 300, fps: 29 },
      { elapsedMin: 30, heapMb: 110.1, geometries: 800, textures: 300, fps: 30 },
      { elapsedMin: 40, heapMb: 110, geometries: 801, textures: 300, fps: 30 },
    ]);
    if (soakDiag.leaked) bad(`P2 soak leaked: ${soakDiag.issues.join('|')}`);
    const fpsDiag = analyzeFrameTimes(Array.from({ length: 120 }, () => 33.4), { targetFps: 30 });
    if (fpsDiag.verdict !== 'halus') bad(`P2 fps verdict=${fpsDiag.verdict}`);
    const longRun = runLongRunAudit(1095);
    if (!longRun.ok) bad(`P2 longrun ok=false: ${longRun.issues.join('|')}`);
    if (longRun.scenarios.length !== 3) bad(`P2 scenarios=${longRun.scenarios.length}`);
    for (const row of longRun.scenarios) {
      if (!row.deterministic || !row.bookkeeping || !row.finite) {
        bad(`P2 scenario ${row.id} det=${row.deterministic} book=${row.bookkeeping} finite=${row.finite}`);
      }
    }
  } catch (err) {
    bad(`P2 THREW ${errText(err)}`);
  }

  console.error(`[DIAG-E] PROBLEM_COUNT=${problems.length}`);
  for (const p of problems) console.error(`[DIAG-E] ${p}`);
});

test('DIAG-SUITE: cari nama tes yang gagal di seluruh suite', () => {
  const files = readdirSync('tests')
    .filter((f) => f.endsWith('.test.ts') && f !== 'zzDiagnoseE.test.ts')
    .map((f) => `tests/${f}`);
  const env: Record<string, string | undefined> = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const res = spawnSync(process.execPath, ['--experimental-strip-types', '--test', '--test-reporter=tap', ...files], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env,
  });
  const out = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  const notOk = out.split('\n').filter((l) => /^not ok /.test(l));
  console.error(`[DIAG-SUITE] exit=${res.status} files=${files.length} notok=${notOk.length}`);
  for (const line of notOk) console.error(`[DIAG-SUITE] ${line.slice(0, 200)}`);
  console.error(`[DIAG-SUITE] tail="${out.slice(-260).replace(/\s+/g, ' ')}"`);
});
