// Interaksi sampah di halaman (`trash`) dan tugas rutin halaman
// (`yard_chore`: sapu pagi / siram sore). Dipindah dari `performInteraction`
// di `main.ts`; semua teks, bayaran, & urutan cabangnya tidak diubah.

import type { GameState, RoomState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { markWeedPulled } from '../../game/core/weedRegrow.ts';
import { getDailyTaskBonusPct } from '../../game/core/dailyTaskVariety.ts';
import { sfx } from '../../audio/index.ts';
import type { BankTxCategory } from './lotAndBanner.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi sampah & tugas halaman. */
export interface YardTrashHost {
  currentState(): GameState;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  syncAndSave(): void;
  scaleRewardByLevel(baseRp: number): number;
  recordDailyActivity(): void;
  adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number): void;
  openQuickRepairMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  openWateringMinigame?(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  openSweepCleanMinigame(title: string, desc: string, onDone: (sweptManually: boolean) => void): void;
  playPlayerGesture(gesture: 'repair' | 'drop', duration?: number): void;
  setPlayerHandProp(kind: 'broom' | 'watering', duration?: number): void;
  spawnPlayerFeedback(kind: 'dust' | 'sparkle'): void;
}

/** Satu tumpukan sampah di halaman: minigame usap sapu singkat (+tombol Lewati), dapat bonus kebersihan. */
export function performTrashInteraction(host: YardTrashHost, trashId?: string): void {
  const st = host.currentState();
  const spot = st.trashSpots.find((t) => t.id === trashId);
  if (!spot || !spot.active) return;

  host.openSweepCleanMinigame(
    '🧹 Sapu & Bersihkan Sampah',
    'Usap kotoran di lantai teras/halaman sampai bersih (+Rp 15.000 & +0,08★ Rating)!',
    (sweptManually) => {
      if (!spot.active) return;
      spot.active = false;
      st.money += 15_000;
      st.totalEarned += 15_000;
      host.clampRating(0.08, 'cleanliness');
      host.recordDailyActivity();
      sfx.playSweep();
      host.setPlayerHandProp('broom', 0.75);
      host.spawnPlayerFeedback(sweptManually ? 'sparkle' : 'dust');
      host.toast(
        sweptManually
          ? 'Sampah disapu kinclong! Bonus +Rp 15.000 & +0,03★ sapu manual.'
          : 'Sampah bersih! Dapat bonus kebersihan +Rp 15.000'
      );
      host.syncAndSave();
    }
  );
}

/** Cabut satu rumpun rumput liar di conblock halaman ala Harvest Moon (permanen tersimpan di save). */
export function performWeedInteraction(host: YardTrashHost, weedId?: string): void {
  if (!weedId) return;
  const st = host.currentState();
  const pulled = (st.pulledWeedIds ??= []);
  if (pulled.includes(weedId)) return;
  // Rumpun baru tumbuh lagi beberapa hari kemudian (tidak setiap hari) supaya terasa alami.
  markWeedPulled(st, weedId);
  const totalWeeds = 16;
  const allCleared = pulled.length >= totalWeeds;
  sfx.playSweep();
  host.playPlayerGesture('drop', 0.85);
  host.spawnPlayerFeedback(allCleared ? 'sparkle' : 'dust');
  if (allCleared) {
    st.money += 25_000;
    st.totalEarned += 25_000;
    host.logBankTx('Bersihkan Semua Rumput Liar', 25_000, 'lainnya');
    host.clampRating(0.1, 'cleanliness');
    host.recordDailyActivity();
    host.toast('🌿 Semua rumput liar halaman bersih! Bonus rapi +Rp 25.000 & +0,10★ Rating!');
  } else {
    host.clampRating(0.01, 'cleanliness');
    host.toast(`🌿 Rumput liar dicabut! (${pulled.length}/${totalWeeds})`);
  }
  host.syncAndSave();
}

/** Tugas halaman harian: sapu pagi (sebelum 14.00) atau siram sore. */
export function performYardChoreInteraction(host: YardTrashHost): void {
  const st = host.currentState();
  const chores = host.ensureDailyChores();
  const isMorning = st.timeOfDay < 14;
  const activeYardTrash = st.trashSpots.filter((s) => s.active);
  const routineDone = isMorning ? chores.sweptMorning : chores.wateredAfternoon;
  if (routineDone && activeYardTrash.length === 0) {
    sfx.playClick();
    host.toast(
      isMorning
        ? 'Halaman pagi sudah disapu bersih! Nanti sore (≥14.00) bisa siram tanaman.'
        : 'Tanaman & teras sore sudah rapi! Besok pagi bisa sapu halaman lagi.'
    );
    return;
  }
  if (routineDone && activeYardTrash.length > 0) {
    const trashPay = activeYardTrash.length * 15_000;
    host.openSweepCleanMinigame(
      `🧹 Sapu ${activeYardTrash.length} Sampah Halaman & Teras`,
      `Usap untuk menyapu bersih ${activeYardTrash.length} tumpukan sampah di halaman & depan kamar (+${formatRupiah(trashPay)})!`,
      () => {
        let cleared = 0;
        for (const s of st.trashSpots) {
          if (s.active) {
            s.active = false;
            cleared++;
          }
        }
        if (cleared > 0) {
          const pay = cleared * 15_000;
          st.money += pay;
          st.totalEarned += pay;
          host.logBankTx(`Sapu ${cleared} Sampah Halaman`, pay, 'lainnya');
          host.clampRating(0.05 * cleared, 'cleanliness');
          sfx.playSweep();
          host.playPlayerGesture('repair', 1.0);
          host.setPlayerHandProp('broom', 0.75);
          host.spawnPlayerFeedback('sparkle');
          host.toast(`Semua ${cleared} sampah halaman disapu bersih! +${formatRupiah(pay)}.`);
          host.syncAndSave();
        }
      }
    );
    return;
  }
  const choreBonusPct = getDailyTaskBonusPct(st, isMorning ? 'sweep' : 'water');
  const baseChorePay = host.scaleRewardByLevel(2_500);
  const chorePay = baseChorePay + Math.round((baseChorePay * choreBonusPct) / 100);
  const coinPay = host.scaleRewardByLevel(2_500);
  const choreTitle = isMorning ? '🧹 Sapu Halaman Pagi' : '🌿 Siram Tanaman & Rapikan Teras';
  const bonusNote = choreBonusPct > 0 ? ` · bonus tugas +${choreBonusPct}%` : '';
  const choreDesc = isMorning
    ? `Usap untuk menyapu daun, debu & sampah di halaman pagi (+${formatRupiah(chorePay)}${bonusNote} & +0,08★ Rating)!`
    : `Siram 3 tanaman sampai tanah lembap, rapikan teras & bersihkan sampah halaman (+${formatRupiah(chorePay)}${bonusNote} & +0,08★ Rating)!`;
  const onChoreDone = () => {
      if (isMorning) chores.sweptMorning = true;
      else chores.wateredAfternoon = true;
      let clearedYard = 0;
      for (const s of st.trashSpots) {
        if (s.active) {
          s.active = false;
          clearedYard++;
        }
      }
      const luckyCoin = isMorning && Math.random() < 0.3;
      const trashBonus = clearedYard * 15_000;
      const reward = chorePay + (luckyCoin ? coinPay : 0) + trashBonus;
      st.money += reward;
      st.totalEarned += reward;
      host.logBankTx(
        luckyCoin
          ? 'Kebersihan Pagi + Rezeki Koin Halaman'
          : isMorning
            ? 'Bonus Kebersihan Pagi'
            : 'Bonus Perawatan Teras Sore',
        reward,
        'lainnya'
      );
      host.clampRating(0.08 + clearedYard * 0.04, 'cleanliness');
      if (luckyCoin) {
        host.toast(`Rezeki pagi! Ketemu uang koin di halaman (+${formatRupiah(coinPay)} ekstra)!`);
      }
      host.recordDailyActivity();
      for (const r of st.rooms) {
        if (r.tenant) host.adjustTenantSatisfaction(r.tenant, 3);
      }
      sfx.playSweep();
      host.playPlayerGesture('repair', 1.0);
      host.setPlayerHandProp(isMorning ? 'broom' : 'watering', isMorning ? 0.75 : 1.5);
      host.spawnPlayerFeedback('sparkle');
      const trashNote = clearedYard > 0 ? ` (${clearedYard} sampah halaman ikut bersih!)` : '';
      host.toast(
        isMorning
          ? `Halaman kinclong!${trashNote} +${formatRupiah(reward)}${bonusNote}, +0,08★ Rating & semua penghuni makin betah!`
          : `Tanaman segar & teras rapi!${trashNote} +${formatRupiah(reward)}${bonusNote}, +0,08★ Rating & kepuasan penghuni naik!`
      );
      host.syncAndSave();
  };
  if (isMorning) {
    host.openSweepCleanMinigame(choreTitle, choreDesc, onChoreDone);
  } else {
    const openWatering = host.openWateringMinigame;
    if (openWatering) openWatering(choreTitle, choreDesc, onChoreDone);
    else host.openQuickRepairMinigame(choreTitle, choreDesc, onChoreDone);
  }
}
