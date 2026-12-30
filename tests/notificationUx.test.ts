import { computeDailyUtilityBill } from '../src/game/economy/greenUtilities.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  createNotificationCenter,
  isBannerLevel,
  markWaNoticesRead,
  pushIncomeNotification,
  pushNotification,
  recentHistory,
  reopenNotification,
  resetNotificationCenter,
  tickNotificationCenter,
  DEDUPE_WINDOW_MS,
  HISTORY_LIMIT,
  MAX_ACTIVE_TOASTS,
  TOAST_VISIBLE_MS,
  type NotificationEntry,
} from '../src/ui/notifications/notificationCenter.ts';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PREF_KEY,
  getDisabledNotificationCategories,
  isNotificationEnabled,
  setNotificationEnabled,
} from '../src/ui/settings/notificationPrefs.ts';
import {
  FURNITURE_NEAR_BROKEN_CONDITION,
  findNearBrokenFurniture,
  forecastLeavingTenants,
  predictCashShortfall,
  summarizeDueSoonBills,
} from '../src/game/core/dailyAlerts.ts';
import {
  DIALOGUE_HISTORY_LIMIT,
  clearDialogueHistory,
  pushDialogueHistory,
  splitDialogueChoices,
  type DialogueHistoryLine,
} from '../src/ui/dialogue/dialogueHistory.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;

function makeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } as unknown as Storage;
}

test('antrean notifikasi: maks 2 toast aktif, sisanya antre, dan pesan sama didedupe 5 dtk', () => {
  const c = createNotificationCenter();
  const out: NotificationEntry[] = [];
  assert.ok(pushNotification(c, 'sukses', 'Sewa masuk +Rp 500.000', 1000));
  assert.equal(pushNotification(c, 'sukses', 'Sewa masuk +Rp 500.000', 1000 + DEDUPE_WINDOW_MS - 1), null);
  assert.ok(pushNotification(c, 'info', 'Paket tiba di gerbang', 2000));
  assert.ok(pushNotification(c, 'sukses', 'Bunga bank masuk', 3000));
  assert.ok(pushNotification(c, 'sukses', 'Level naik', 4000));
  assert.equal(c.queue.length, 4);

  tickNotificationCenter(c, 5000, out);
  assert.equal(out.length, 1, 'hanya satu toast per jeda 350ms');
  tickNotificationCenter(c, 5400, out);
  assert.equal(c.active.length, MAX_ACTIVE_TOASTS);
  tickNotificationCenter(c, 5500, out);
  assert.equal(out.length, 0, 'antrean menunggu toast aktif habis');
  assert.equal(c.queue.length, 2);

  // Setelah 2,8 dtk toast aktif hilang & antrean jalan lagi.
  tickNotificationCenter(c, 5400 + TOAST_VISIBLE_MS + 10, out);
  assert.ok(out.length >= 1);
  assert.equal(c.queue.length, 1);
});

test('tingkat peringatan/kritis tampil sebagai banner; riwayat bisa dibuka kembali', () => {
  const c = createNotificationCenter();
  const out: NotificationEntry[] = [];
  const warn = pushNotification(c, 'peringatan', 'Kipas Kamar 102 tinggal 35%', 1000)!;
  const crit = pushNotification(c, 'kritis', 'Progres gagal disimpan', 2000)!;
  assert.equal(isBannerLevel(warn.level), true);
  assert.equal(isBannerLevel(crit.level), true);
  assert.equal(isBannerLevel('sukses'), false);

  tickNotificationCenter(c, 3000, out);
  assert.equal(out.length, 1);
  tickNotificationCenter(c, 3500, out);
  assert.equal(out[0].id, crit.id);

  // Sudah tampil & masih aktif → tidak bisa dibuka ulang.
  assert.equal(reopenNotification(c, warn.id, 4000), null);
  // Setelah hilang dari aktif (lewat 3,6 dtk), bisa dibuka ulang dari riwayat.
  tickNotificationCenter(c, 10000, out);
  assert.ok(reopenNotification(c, warn.id, 10500));
  assert.equal(c.queue[0].id, warn.id);
  assert.ok(recentHistory(c, 10).some((e) => e.id === warn.id));
  assert.equal(c.history.length <= HISTORY_LIMIT, true);
});

test('notifikasi pemasukan serentak digabung jadi satu baris', () => {
  const c = createNotificationCenter();
  const e1 = pushIncomeNotification(c, 'Sewa', 500_000, 1000, rp)!;
  assert.equal(e1.message, `Sewa masuk +${rp(500_000)}`);
  const e2 = pushIncomeNotification(c, 'Sewa', 500_000, 2000, rp)!;
  assert.equal(e2.id, e1.id);
  assert.equal(e2.message, `2 Sewa masuk +${rp(1_000_000)}`);
  assert.equal(e2.incomeCount, 2);
  // Label lain tidak digabung.
  const e3 = pushIncomeNotification(c, 'Tip', 10_000, 3000, rp)!;
  assert.notEqual(e3.id, e1.id);
  assert.equal(c.queue.length, 2);
});

test('preferensi jenis notifikasi tersimpan & dibaca dari storage', () => {
  const storage = makeStorage();
  for (const cat of NOTIFICATION_CATEGORIES) assert.equal(isNotificationEnabled(cat.id, storage), true);
  setNotificationEnabled('pemasukan', false, storage);
  setNotificationEnabled('furnitur', false, storage);
  assert.equal(isNotificationEnabled('pemasukan', storage), false);
  assert.equal(isNotificationEnabled('tagihan', storage), true);
  assert.deepEqual(getDisabledNotificationCategories(storage).sort(), ['furnitur', 'pemasukan']);
  setNotificationEnabled('pemasukan', true, storage);
  assert.deepEqual(getDisabledNotificationCategories(storage), ['furnitur']);
  assert.ok(NOTIFICATION_PREF_KEY.includes('notif'));

  const html = renderSettingsModalHtml({
    activeTab: 'kos',
    audio: { master: 1, sfx: 1, bgm: 0.5, muted: false },
    kosName: 'Kos Berkah',
    cameraMode: 'isometric',
    graphicsLite: false,
    branchCount: 1,
    rating: 4.5,
    hasLandUpgrade: false,
    notifDisabled: ['pemasukan'],
  });
  assert.ok(html.includes('id="btn-notif-pemasukan-on"'));
  assert.ok(html.includes('id="btn-notif-pemasukan-off" class="btn-primary"'));
  assert.ok(html.includes('id="btn-notif-tagihan-on" class="btn-primary"'));
});

test('peringatan harian: tagihan besok, sewa bukan pengeluaran, furnitur hampir rusak, penghuni akan keluar', () => {
  const st = createInitialState('normal');
  const t = {
    name: 'Rina',
    activity: 'in_room',
    rentStatus: 'due',
    nextBillDay: st.day + 1,
    agreedRent: 600_000,
    missedPayments: 0,
  };
  st.rooms[0].tenant = t as unknown as NonNullable<typeof st.rooms[0]['tenant']>;
  st.money = 200_000;
  const due = summarizeDueSoonBills(st);
  assert.ok(due);
  assert.equal(due.count, 1);
  assert.equal(due.total, 600_000);
  assert.equal(predictCashShortfall(st), null);
  assert.match(due.text, /besok/);
  t.nextBillDay = st.day;
  assert.match(summarizeDueSoonBills(st)!.text, /hari ini/);
  st.money = 1_000_000;
  assert.equal(predictCashShortfall(st), null);

  st.rooms[1].furniture.kipas = true;
  st.rooms[1].furnitureCondition = { ...st.rooms[1].furnitureCondition, kipas: FURNITURE_NEAR_BROKEN_CONDITION - 5 };
  const broken = findNearBrokenFurniture(st);
  assert.equal(broken.length, 1);
  assert.equal(broken[0].furnitureId, 'kipas');
  assert.equal(broken[0].condition, FURNITURE_NEAR_BROKEN_CONDITION - 5);

  // Penghuni yang janji bayar hari ini masuk daftar akan keluar.
  (t as { rentStatus: string; politePayDay?: number }).rentStatus = 'paid';
  (t as { politePayDay?: number }).politePayDay = st.day;
  const leaving = forecastLeavingTenants(st);
  assert.equal(leaving.length, 1);
  assert.equal(leaving[0].reason, 'janji_bayar');
  assert.match(leaving[0].text, /Rina/);
});

test('riwayat dialog dibatasi 6 bubble & pilihan dialog dilipat setelah 3', () => {
  const hist: DialogueHistoryLine[] = [];
  for (let i = 0; i < 10; i++) pushDialogueHistory(hist, 'Bu Dewi', `Pesan ${i}`);
  assert.equal(hist.length, DIALOGUE_HISTORY_LIMIT);
  assert.equal(hist[0].text, 'Pesan 4');
  pushDialogueHistory(hist, 'Bu Dewi', 'Pesan 9');
  assert.equal(hist.length, DIALOGUE_HISTORY_LIMIT, 'pesan sama berturut-turut tidak dobel');
  clearDialogueHistory(hist);
  assert.equal(hist.length, 0);

  const choices = [1, 2, 3, 4, 5];
  const split = splitDialogueChoices(choices);
  assert.deepEqual(split.primary, [1, 2, 3]);
  assert.deepEqual(split.extra, [4, 5]);
  const small = splitDialogueChoices([1, 2]);
  assert.deepEqual(small.primary, [1, 2]);
  assert.deepEqual(small.extra, []);
});

test('wiring: pusat notifikasi, peringatan harian, & riwayat dialog terpasang di main & UI', () => {
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('tickNotificationCenter('));
  assert.ok(mainSrc.includes('pushIncomeNotification('));
  assert.ok(mainSrc.includes('this.tickNotifications(now)'));
  assert.ok(mainSrc.includes('this.checkDailyAlerts()'));
  assert.ok(!mainSrc.includes('hud-notif-history'));
  assert.ok(mainSrc.includes('predictCashShortfall(this.state)'));
  assert.ok(mainSrc.includes('forecastLeavingTenants(this.state)'));
  assert.ok(mainSrc.includes('findNearBrokenFurniture(this.state)'));

  const dlgSrc = readFileSync(resolve('src/ui/dialogue/NpcDialogueUI.ts'), 'utf8');
  assert.ok(dlgSrc.includes('splitDialogueChoices(cfg.choices)'));
  assert.ok(dlgSrc.includes('pushDialogueHistory(this.history'));
  assert.ok(dlgSrc.includes('Pilihan lain (${extra.length})'));

  const modalSrc = readFileSync(resolve('src/ui/modals/settingsModal.ts'), 'utf8');
  assert.ok(modalSrc.includes('setNotificationEnabled(cat.id'));

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.notif-banner {'));
  assert.ok(css.includes('#btn-phone[data-unread-notice]'));
  assert.ok(css.includes('.rpg-history-panel {'));
});

test('reset pusat notifikasi saat mulai game baru mengosongkan riwayat & antrean lama', () => {
  const c = createNotificationCenter();
  const out: NotificationEntry[] = [];
  assert.ok(pushNotification(c, 'sukses', 'Sewa masuk +Rp 500.000', 1000));
  assert.ok(pushNotification(c, 'peringatan', 'Kipas Kamar 102 tinggal 35%', 2000));
  const inc = pushIncomeNotification(c, 'Sewa', 500_000, 30000, rp)!;
  tickNotificationCenter(c, 31000, out);
  assert.ok(c.history.length > 0);

  resetNotificationCenter(c);
  assert.equal(c.history.length, 0, 'riwayat lama harus kosong');
  assert.equal(c.queue.length, 0, 'antrean lama harus kosong');
  assert.equal(c.active.length, 0, 'toast aktif lama harus kosong');
  assert.equal(c.nextId, 1);
  assert.equal(c.lastMsg, '');

  // Pesan yang sama persis tetap boleh muncul lagi & pemasukan tidak digabung dengan run lama.
  const again = pushNotification(c, 'sukses', 'Sewa masuk +Rp 500.000', 32000);
  assert.ok(again, 'dedupe pesan lama tidak boleh memblokir run baru');
  const freshInc = pushIncomeNotification(c, 'Sewa', 750_000, 32000, rp)!;
  assert.notEqual(freshInc.id, inc.id);
  assert.equal(freshInc.incomeCount, 1, 'pemasukan run baru tidak digabung dengan run lama');
  assert.equal(recentHistory(c, 10).length, 2);
});

test('semua jalur mulai baru / muat save mereset riwayat notifikasi HUD', () => {
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('resetNotificationCenter(this._notifications)'));
  assert.ok(mainSrc.includes('resetNotifications: () => this.resetNotificationHistory(),'));
  const replaceBlock = mainSrc.match(/replaceState: \(next\) => \{[\s\S]*?\n      \},/);
  assert.ok(replaceBlock && replaceBlock[0].includes('this.resetNotificationHistory()'), 'replaceState (muat slot / reset Hari 1 / skenario tes) wajib reset notifikasi');
  const importBlock = mainSrc.match(/applyLoadedSave\(state: GameState\) \{[\s\S]*?\n  \}/);
  assert.ok(importBlock && importBlock[0].includes('this.resetNotificationHistory()'), 'impor save wajib reset notifikasi');
  const bankruptBlock = mainSrc.match(/btn-bankrupt-new[\s\S]*?\n    \}\);/);
  assert.ok(bankruptBlock && bankruptBlock[0].includes('this.resetNotificationHistory()'), 'mulai baru setelah bangkrut wajib reset notifikasi');

  const titleSrc = readFileSync(resolve('src/ui/titleScreen.ts'), 'utf8');
  assert.ok(titleSrc.includes('host.resetNotifications();'));
  const bindingsSrc = readFileSync(resolve('src/ui/titleScreenBindings.ts'), 'utf8');
  assert.ok(bindingsSrc.includes('host.resetNotifications();'));
});

test('saldo rutin besok mencakup tunggakan dan autodebit hanya saat jatuh tempo', () => {
  const st = createInitialState('normal');
  st.money = 0;
  st.day = 10;
  const base = predictCashShortfall(st)!;
  assert.ok(base.shortfall > 0);
  st.money = base.dueTotal;
  assert.equal(predictCashShortfall(st), null);
  st.risk = { ...st.risk, unpaidStaffSalary: 120000, loanBalance: 500000, loanAutoDebit: true } as NonNullable<typeof st.risk>;
  assert.equal(predictCashShortfall(st)?.shortfall, 120000);
  st.day = 30;
  assert.ok(predictCashShortfall(st)!.shortfall > 120000);
  st.testMode = true;
  assert.equal(predictCashShortfall(st), null);
});

test('peringatan saldo memperhitungkan lampu dan kebersihan pada hari biasa', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.money = computeDailyUtilityBill(st).total;
  assert.equal(predictCashShortfall(st)?.shortfall, ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost);
});

test('8C: pesan berselang tetap dedupe, eskalasi dan pemasukan asli tidak hilang', () => {
  const c = createNotificationCenter();
  assert.ok(pushNotification(c, 'peringatan', 'Lampu rusak', 1000));
  assert.ok(pushNotification(c, 'info', 'Hari baru', 1200));
  assert.equal(pushNotification(c, 'peringatan', 'Lampu rusak', 1300), null);
  assert.ok(pushNotification(c, 'kritis', 'Lampu rusak', 1400));
  assert.ok(pushNotification(c, 'peringatan', 'Lampu rusak', 6000));
  const first = pushIncomeNotification(c, 'Sewa', 100, 7000, rp)!;
  tickNotificationCenter(c, 7200, []);
  c.queue.splice(c.queue.indexOf(first), 1);
  assert.ok(pushIncomeNotification(c, 'Sewa', 100, 7300, rp));
});

test('titik penting aktif sejak pesan mengantre, tidak menyala ulang setelah dibaca', () => {
  const c = createNotificationCenter();
  pushNotification(c, 'sukses', 'Sewa diterima', 1000);
  assert.equal(c.unreadImportant, false);
  pushNotification(c, 'mendesak', 'Keluhan', 1100);
  assert.equal(c.unreadImportant, true);
  c.pendingImportant.clear();
  tickNotificationCenter(c, 1200, []);
  tickNotificationCenter(c, 1800, []);
  assert.equal(c.unreadImportant, false);
  pushNotification(c, 'kritis', 'Gagal simpan', 2000);
  assert.equal(c.unreadImportant, true);
  resetNotificationCenter(c);
  assert.equal(c.unreadImportant, false);
  assert.ok(TOAST_VISIBLE_MS >= 2000 && TOAST_VISIBLE_MS <= 3000);
});

test('baca WA hanya memadamkan penanda kamar terkait, tanpa menghapus riwayat', () => {
  const c = createNotificationCenter();
  pushNotification(c, 'peringatan', 'WA Baru dari Budi (K.101): WiFi lemot!', 1000);
  pushNotification(c, 'peringatan', 'WA Baru dari Sari (Kamar 102)! Ada keluhan kamar', 1100);
  markWaNoticesRead(c, 101, true);
  assert.equal(c.unreadImportant, true);
  markWaNoticesRead(c, 102, false);
  assert.equal(c.unreadImportant, false);
  tickNotificationCenter(c, 2000, []);
  assert.equal(c.unreadImportant, false);
  assert.equal(recentHistory(c).length, 2);
  pushNotification(c, 'peringatan', 'WA Baru dari Budi (K.101): Minta AC', 3000);
  assert.equal(c.unreadImportant, true);
});

test('WA umum menunggu semua chat dibaca, peringatan lain tetap aktif', () => {
  const c = createNotificationCenter();
  pushNotification(c, 'mendesak', 'Keluhan baru via WA', 1000);
  markWaNoticesRead(c, 101, true);
  assert.equal(c.unreadImportant, true);
  markWaNoticesRead(c, 102, false);
  assert.equal(c.unreadImportant, false);

  pushNotification(c, 'kritis', 'Gagal simpan', 2000);
  pushNotification(c, 'peringatan', 'Keluhan Kamar 101', 2100);
  markWaNoticesRead(c, 101, false);
  assert.equal(c.unreadImportant, true);
  for (let i = 0; i < HISTORY_LIMIT - 1; i++) pushNotification(c, 'info', String(i), 3000 + i);
  assert.equal(c.unreadImportant, false);
});
