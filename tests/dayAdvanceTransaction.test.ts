import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState, loadStateDetailed } from '../src/game/save/saveState.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import { SaveManager } from '../src/game/save/saveManager.ts';
import {
  DAY_TX_KEY,
  MAX_DAY_ADVANCE_ATTEMPTS,
  canRetryDayAdvance,
  classifyDayTxRecovery,
  clearDayTxMarker,
  createDayAdvanceTransaction,
  planDayAdvanceFailure,
  readDayTxMarker,
  recordDayAdvancePhase,
  resolveStateForConsistentSave,
  restoreDayAdvanceSnapshot,
  verifyDayAdvanceResult,
  writeDayTxMarker,
} from '../src/game/save/dayAdvanceTransaction.ts';

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => {
      m.set(k, String(v));
    },
    removeItem: (k: string) => {
      m.delete(k);
    },
    clear: () => m.clear(),
    length: m.size,
    key: (i: number) => [...m.keys()][i] ?? null,
  } as Storage;
}

test('FINAL-01: snapshot diambil SEBELUM mutasi hari & bisa dipulihkan utuh', () => {
  const st = createInitialState();
  st.day = 3;
  st.money = 500_000;
  const tx = createDayAdvanceTransaction(st, 1_000);
  assert.equal(tx.prevDay, 3);
  assert.equal(tx.attempts, 1);
  assert.equal(tx.phasesDone, 0);
  assert.equal(tx.failedPhase, null);
  assert.equal(tx.lastError, null);

  // Simulasi fase hari berjalan mengubah state (hari maju, uang terpotong, fasilitas berubah).
  st.day = 4;
  st.money = 0;
  st.wifiBroken = true;
  st.trashSpots = [];

  const restored = restoreDayAdvanceSnapshot(tx.snapshotJson);
  assert.ok(restored);
  assert.equal(restored.day, 3);
  assert.equal(restored.money, 500_000);
  assert.equal(restored.wifiBroken, false);
  assert.equal(restored.trashSpots.length > 0, true);
  assert.equal(JSON.stringify(restored), tx.snapshotJson);

  // Snapshot rusak / tidak masuk akal ditolak (null), tidak melempar.
  assert.equal(restoreDayAdvanceSnapshot('{rusak'), null);
  assert.equal(restoreDayAdvanceSnapshot('{"rooms":[]}'), null);
  assert.equal(restoreDayAdvanceSnapshot('null'), null);
});

test('FINAL-01: save yang dipaksa saat hari berganti menulis snapshot, bukan state setengah jadi', () => {
  const storage = fakeStorage();
  const mgr = new SaveManager(storage);
  const live = createInitialState();
  live.day = 5;
  live.money = 500_000;
  mgr.writeNow(live);
  const tx = createDayAdvanceTransaction(live, 1_000);

  // Fase 0 & 1 sudah jalan: hari jadi 6 dan saldo terpotong, lalu aplikasi di-background
  // (flushSaveNow) → save harus tetap berisi snapshot hari 5 yang valid.
  live.day = 6;
  live.money = 485_000;
  mgr.writeNow(resolveStateForConsistentSave(true, tx, live));
  const loaded = loadStateDetailed(storage).state;
  assert.ok(loaded);
  assert.equal(loaded.day, 5);
  assert.equal(loaded.money, 500_000);

  // Di luar transisi ganti hari → state berjalan yang ditulis.
  mgr.writeNow(resolveStateForConsistentSave(false, tx, live));
  assert.equal(loadStateDetailed(storage).state?.day, 6);
  // Tanpa transaksi → state berjalan.
  const other = createInitialState();
  other.day = 2;
  assert.equal(resolveStateForConsistentSave(true, null, other), other);
});

test('FINAL-02: fase yang selesai dicatat & kegagalan pertama dijadwalkan retry, kedua rollback', () => {
  const st = createInitialState();
  st.day = 7;
  st.money = 200_000;
  let tx = createDayAdvanceTransaction(st, 1_000);
  tx = recordDayAdvancePhase(tx, 0);
  assert.equal(tx.phasesDone, 1);
  tx = recordDayAdvancePhase(tx, 1);
  assert.equal(tx.phasesDone, 2);
  assert.equal(recordDayAdvancePhase(tx, 0).phasesDone, 2); // tidak mundur
  assert.equal(recordDayAdvancePhase(tx, Number.NaN), tx);
  assert.equal(canRetryDayAdvance(tx), true);

  // Simulasi state setengah jadi (hari sudah maju) sebelum fase gagal.
  st.day = 8;
  st.money = 0;

  const first = planDayAdvanceFailure(tx, 2, new Error('fase 2 meledak'));
  assert.equal(MAX_DAY_ADVANCE_ATTEMPTS, 2);
  assert.equal(first.action, 'retry');
  assert.equal(first.tx.attempts, 2);
  assert.equal(first.tx.failedPhase, 2);
  assert.equal(first.tx.phasesDone, 0);
  assert.match(first.errorMessage, /fase 2 meledak/);
  assert.ok(first.restored);
  assert.equal(first.restored.day, 7);
  assert.equal(first.restored.money, 200_000);
  assert.equal(canRetryDayAdvance(first.tx), false);

  const second = planDayAdvanceFailure(first.tx, 3, 'teks error');
  assert.equal(second.action, 'rollback');
  assert.equal(second.tx.attempts, 2);
  assert.equal(second.tx.failedPhase, 3);
  assert.equal(second.errorMessage, 'teks error');
  assert.ok(second.restored);
  assert.equal(second.restored.day, 7);

  // Snapshot rusak → rollback walau masih ada jatah retry.
  const broken = { ...tx, snapshotJson: '{rusak' };
  const planBroken = planDayAdvanceFailure(broken, 1, new Error('x'));
  assert.equal(planBroken.action, 'rollback');
  assert.equal(planBroken.restored, null);
});

test('FINAL-02: hasil ganti hari dicocokkan dengan transaksi sebelum ditutup', () => {
  const st = createInitialState();
  st.day = 2;
  st.money = 300_000;
  const tx = createDayAdvanceTransaction(st, 1_000);

  assert.equal(verifyDayAdvanceResult(tx, { ...st, day: 3 }).ok, true);
  const stuck = verifyDayAdvanceResult(tx, { ...st, day: 2 });
  assert.equal(stuck.ok, false);
  assert.match(stuck.reason ?? '', /Hari tidak maju tepat 1/);
  const nanMoney = verifyDayAdvanceResult(tx, { ...st, day: 3, money: Number.NaN });
  assert.equal(nanMoney.ok, false);
  assert.match(nanMoney.reason ?? '', /Saldo/);
  const nanRating = verifyDayAdvanceResult(tx, { ...st, day: 3, rating: Number.NaN });
  assert.equal(nanRating.ok, false);
  assert.match(nanRating.reason ?? '', /Rating/);
  const noRooms = verifyDayAdvanceResult(tx, { ...st, day: 3, rooms: [] });
  assert.equal(noRooms.ok, false);
  const noName = verifyDayAdvanceResult(tx, { ...st, day: 3, kosName: '   ' });
  assert.equal(noName.ok, false);
});

test('FINAL-01: penanda transaksi mendeteksi crash di tengah ganti hari & tahan storage error', () => {
  const storage = fakeStorage();
  const st = createInitialState();
  st.day = 3;
  const tx = createDayAdvanceTransaction(st, 1_000);
  writeDayTxMarker(storage, tx, 'running');
  const marker = readDayTxMarker(storage);
  assert.ok(marker);
  assert.equal(marker.prevDay, 3);
  assert.equal(marker.startedAt, 1_000);
  assert.equal(marker.attempts, 1);
  assert.equal(marker.status, 'running');
  assert.equal(marker.error, undefined);

  assert.equal(classifyDayTxRecovery(marker, 3), 'unfinished_pre_day');
  assert.equal(classifyDayTxRecovery(marker, 4), 'completed_after_save');
  assert.equal(classifyDayTxRecovery(marker, 9), 'unexpected');
  assert.equal(classifyDayTxRecovery(marker, null), 'unexpected');
  assert.equal(classifyDayTxRecovery(null, 3), 'none');

  const failed = planDayAdvanceFailure(tx, 1, new Error('gagal fase'));
  writeDayTxMarker(storage, failed.tx, 'rolled_back');
  const rolled = readDayTxMarker(storage);
  assert.ok(rolled);
  assert.equal(rolled.status, 'rolled_back');
  assert.equal(rolled.error, 'gagal fase');
  assert.equal(classifyDayTxRecovery(rolled, 3), 'none');
  clearDayTxMarker(storage);
  assert.equal(readDayTxMarker(storage), null);

  storage.setItem(DAY_TX_KEY, '{rusak');
  assert.equal(readDayTxMarker(storage), null);

  const throwing = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('full');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.doesNotThrow(() => writeDayTxMarker(throwing, tx, 'running'));
  assert.equal(readDayTxMarker(throwing), null);
  assert.doesNotThrow(() => clearDayTxMarker(throwing));
});

test('FINAL-01/FINAL-02: simulasi crash di tengah ganti hari → save tetap snapshot lalu retry berhasil', () => {
  const storage = fakeStorage();
  const mgr = new SaveManager(storage);
  const live: GameState = createInitialState();
  live.day = 3;
  live.money = 500_000;
  mgr.writeNow(live);

  // Mulai ganti hari: snapshot + penanda 'running'.
  let tx = createDayAdvanceTransaction(live, 1_000);
  tx = recordDayAdvancePhase(tx, 0);
  writeDayTxMarker(storage, tx, 'running');
  // Fase 1 mengubah state jadi setengah jalan, lalu aplikasi mati (flushSaveNow terpaksa).
  live.day = 4;
  live.money = 420_000;
  mgr.writeNow(resolveStateForConsistentSave(true, tx, live));

  // Aplikasi dibuka lagi: save berisi snapshot hari 3 (valid, bukan setengah jadi).
  const loaded = loadStateDetailed(storage).state;
  assert.ok(loaded);
  assert.equal(loaded.day, 3);
  assert.equal(loaded.money, 500_000);
  assert.equal(classifyDayTxRecovery(readDayTxMarker(storage), loaded.day), 'unfinished_pre_day');

  // Fase gagal → rollback ke snapshot, lalu retry dari awal & selesai dengan hari 4.
  const plan = planDayAdvanceFailure(tx, 1, new Error('fase 1 gagal'));
  assert.equal(plan.action, 'retry');
  assert.ok(plan.restored);
  const retried: GameState = plan.restored;
  retried.day += 1;
  retried.money = 420_000;
  const retriedTx = recordDayAdvancePhase(plan.tx, 0);
  assert.equal(verifyDayAdvanceResult(retriedTx, retried).ok, true);
  mgr.writeNow(retried);
  clearDayTxMarker(storage);
  assert.equal(loadStateDetailed(storage).state?.day, 4);
  assert.equal(readDayTxMarker(storage), null);
  assert.equal(SAVE_KEY, 'juragan_kos_save_v1');
});
