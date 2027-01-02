import type { GameState, RoomState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { markWeedPulled } from '../../game/core/weedRegrow.ts';
import { getDailyTaskBonusPct } from '../../game/core/dailyTaskVariety.ts';
import { sfx } from '../../audio/index.ts';
import type { BankTxCategory } from './lotAndBanner.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi sampah & tugas halaman. */
export interface YardTrashHost {
  nearObject(id: string): boolean;
  showReward(amount: number): void;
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
  openWateringMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  openSweepCleanMinigame(title: string, desc: string, onDone: (sweptManually: boolean) => void): void;
  playPlayerGesture(gesture: 'repair' | 'drop', duration?: number): void;
  setPlayerHandProp(kind: 'broom' | 'watering', duration?: number): void;
  spawnPlayerFeedback(kind: 'dust' | 'sparkle'): void;
}

/** Satu tumpukan sampah di halaman: minigame usap sapu singkat (+tombol Lewati), dapat bonus kebersihan. */
export function performTrashInteraction(host: YardTrashHost, trashId?: string): void {
  const st = host.currentState();
  const spot = st.trashSpots.find((t) => t.id === trashId);
  const day = st.day;
  const nearby = () => host.currentState() === st && st.day === day && spot?.active && host.nearObject(`trash_${trashId}`);
  if (!spot || !nearby()) return;

  host.openSweepCleanMinigame(
    '🧹 Sapu & Bersihkan Sampah',
    'Usap kotoran di lantai teras/halaman sampai bersih (+Rp 15.000 dan bonus jika disapu manual)!',
    (sweptManually) => {
      if (!nearby()) return;
      spot.active = false;
      const chores = host.ensureDailyChores();
      const morning = spot.roomIndex === null && st.timeOfDay < 14 && !chores.sweptMorning;
      const coin = morning && Math.random() < 0.3 ? host.scaleRewardByLevel(2_500) : 0;
      if (morning) chores.sweptMorning = true;
      const pay = 15_000 + (morning ? dailyPay(host, 'sweep') : 0) + coin;
      host.clampRating(0.08, 'cleanliness');
      finish(host, pay, morning ? 'Sapu pagi' : 'Sampah bersih', morning, sweptManually);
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


function dailyPay(host: YardTrashHost, kind: 'sweep' | 'water') {
  const base = host.scaleRewardByLevel(2_500);
  return base + Math.round(base * getDailyTaskBonusPct(host.currentState(), kind) / 100);
}

function finish(host: YardTrashHost, pay: number, title: string, routine: boolean, manual: boolean, water = false) {
  const st = host.currentState();
  st.money += pay;
  st.totalEarned += pay;
  host.logBankTx(title, pay, 'lainnya');
  host.recordDailyActivity();
  if (routine) for (const r of st.rooms) {
    if (r.tenant) host.adjustTenantSatisfaction(r.tenant, 3);
  }
  if (!water) sfx.playSweep();
  host.playPlayerGesture('repair', water ? 1.5 : 0.75);
  host.setPlayerHandProp(water ? 'watering' : 'broom', water ? 1.5 : 0.75);
  host.spawnPlayerFeedback(manual || water ? 'sparkle' : 'dust');
  host.showReward(pay);
  host.toast(`${title} · +${formatRupiah(pay)}${manual && !water ? ' · +0,03★ sapu manual' : ''}`);
  host.syncAndSave();
}

/** Satu pot sudut yang terlihat cukup untuk rutinitas sore. */
export function performYardChoreInteraction(host: YardTrashHost, id: string): void {
  const st = host.currentState();
  const day = st.day;
  if (!id.startsWith('corner_pot_') || !host.nearObject(id)) return;
  if (st.timeOfDay < 14) return host.toast('Siram pot mulai pukul 14.00.');
  if (host.ensureDailyChores().wateredAfternoon) return host.toast('Tugas siram sore sudah selesai.');
  const pay = dailyPay(host, 'water');
  host.openWateringMinigame('Siram tanaman di pot', `Basahi tanah sampai merata (+${formatRupiah(pay)}).`, () => {
    if (host.currentState() !== st || day !== st.day || st.timeOfDay < 14 || !host.nearObject(id)) return;
    const chores = host.ensureDailyChores();
    if (chores.wateredAfternoon) return;
    chores.wateredAfternoon = true;
    host.clampRating(0.08, 'cleanliness');
    finish(host, pay, 'Siram pot sore', true, true, true);
  });
}
