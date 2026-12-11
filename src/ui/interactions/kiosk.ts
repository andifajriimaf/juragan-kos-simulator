// Interaksi Kios Teras (`dispenser_galon`): kulakan & jual galon air minum
// dan kuota agen token PLN, plus isi ulang galon bersama. Dipindah dari
// `performInteraction` di `main.ts`; semua harga, teks, & efeknya tidak diubah.

import type { GameState, InteractableInfo, RoomState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import type { BankTxCategory } from './lotAndBanner.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi Kios Teras. */
export interface KioskHost {
  currentState(): GameState;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  syncAndSave(): void;
  spendEnergy(amount: number): void;
  recordDailyActivity(): void;
  adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number): void;
  openQuickRepairMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  playPlayerGesture(gesture: 'celebrate' | 'nod', duration?: number): void;
  spawnPlayerFeedback(kind: 'cash'): void;
}

/** Kios Teras: galon & token listrik (kulakan, isi galon bersama, jual eceran). */
export function performDispenserInteraction(host: KioskHost, target: InteractableInfo): void {
  const st = host.currentState();
  const chores = host.ensureDailyChores();
  const galonSold = chores.galonSoldCount ?? 0;
  const tokenSold = chores.tokenSoldCount ?? 0;
  const galonStock = st.galonStock ?? (st.galonStock = 2);
  const tokenQuota = st.tokenQuota ?? (st.tokenQuota = 2);
  const occupiedCount = st.rooms.filter((r) => Boolean(r.tenant)).length;
  const galonPay = Math.min(30_000, occupiedCount * 5_000);
  const canRefillCommunal = !chores.galonRefilled && occupiedCount > 0 && (galonStock > 0 || Boolean(st.testMode));
  const galonSellPrice = 22_000; // Harga realistis galon Rp 22rb (modal Rp 14rb -> untung Rp 8rb/galon)
  const galonRestockCost = st.testMode ? 0 : 70_000; // 5 galon @ Rp 14rb
  const tokenSellPrice = 25_000; // Token PLN 20rb + admin Rp 5rb -> untung bersih Rp 5rb/transaksi
  const tokenRestockCost = st.testMode ? 0 : 100_000; // 5 kuota token 20rb @ Rp 20rb
  const ctx: DispenserCtx = { st, chores, galonSold, tokenSold, galonStock, tokenQuota, occupiedCount, galonPay, canRefillCommunal, galonSellPrice, galonRestockCost, tokenSellPrice, tokenRestockCost };
  renderDispenserModal(host, ctx);
  bindDispenserButtons(host, target, ctx);

}
interface DispenserCtx {
  st: GameState;
  chores: ReturnType<KioskHost['ensureDailyChores']>;
  galonSold: number;
  tokenSold: number;
  galonStock: number;
  tokenQuota: number;
  occupiedCount: number;
  galonPay: number;
  canRefillCommunal: boolean;
  galonSellPrice: number;
  galonRestockCost: number;
  tokenSellPrice: number;
  tokenRestockCost: number;
}

function renderDispenserModal(host: KioskHost, ctx: DispenserCtx): void {
  const { st, chores, galonSold, tokenSold, galonStock, tokenQuota, occupiedCount, galonPay, canRefillCommunal, galonSellPrice, galonRestockCost, tokenSellPrice, tokenRestockCost } = ctx;
  host.openModal(
    '💧 Kios Teras: Galon & Token Listrik',
    `
    <p class="modal-desc">Kulakan stok <b>Galon</b> &amp; <b>Kuota Agen Token PLN</b> dulu, lalu layani anak kos &amp; warga untuk pemasukan harian!</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;padding:8px 10px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;font-size:12px;">
      <div>🧊 Stok Galon: <b>${galonStock} galon</b></div>
      <div>⚡ Kuota Token: <b>${tokenQuota} transaksi</b></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
      <button id="btn-kios-refill" class="btn-primary" ${canRefillCommunal ? '' : 'disabled style="opacity:0.55;"'}>
        ${
          chores.galonRefilled
            ? '✓ Galon Bersama Hari Ini Sudah Penuh'
            : occupiedCount === 0
              ? '💧 Isi Galon Bersama (Menunggu ada penghuni kos)'
              : galonStock <= 0 && !st.testMode
                ? '💧 Isi Galon Bersama (Butuh 1 stok galon — Kulakan dulu)'
                : `💧 Isi Ulang Galon Bersama (${occupiedCount} penghuni · +${formatRupiah(galonPay)} · −1 stok · +0,06★)`
        }
      </button>
      <div style="display:flex;gap:6px;">
        <button id="btn-kios-buy-galon" class="btn-primary" style="flex:1;background:#0f766e;font-size:12px;">
          🛒 Kulakan +5 Galon (${galonRestockCost === 0 ? 'GRATIS' : formatRupiah(galonRestockCost)})
        </button>
        <button id="btn-kios-buy-token" class="btn-primary" style="flex:1;background:#7c3aed;font-size:12px;">
          🛒 Isi +5 Kuota Token (${tokenRestockCost === 0 ? 'GRATIS' : formatRupiah(tokenRestockCost)})
        </button>
      </div>
      <button id="btn-kios-galon" class="btn-primary" style="background:linear-gradient(135deg,#0284c7,#0369a1);${galonSold >= 4 || galonStock <= 0 ? 'opacity:0.55;' : ''}" ${galonSold >= 4 || galonStock <= 0 ? 'disabled' : ''}>
        ${
          galonSold >= 4
            ? '✓ Pembeli Galon Hari Ini Selesai (4/4)'
            : galonStock <= 0
              ? '🧊 Stok Galon Habis — Kulakan Dulu!'
              : `🧊 Jual 1 Galon (${galonSold}/4 · Terima ${formatRupiah(galonSellPrice)} · −1 stok · −8⚡)`
        }
      </button>
      <button id="btn-kios-token" class="btn-primary" style="background:linear-gradient(135deg,#d97706,#b45309);${tokenSold >= 4 || tokenQuota <= 0 ? 'opacity:0.55;' : ''}" ${tokenSold >= 4 || tokenQuota <= 0 ? 'disabled' : ''}>
        ${
          tokenSold >= 4
            ? '✓ Pembeli Token PLN Hari Ini Selesai (4/4)'
            : tokenQuota <= 0
              ? '⚡ Kuota Token Habis — Isi Saldo Agen Dulu!'
              : `⚡ Jual 1 Token PLN (${tokenSold}/4 · Terima ${formatRupiah(tokenSellPrice)} · −1 kuota · −6⚡)`
        }
      </button>
    </div>
    `
  );
}

function bindDispenserButtons(host: KioskHost, target: InteractableInfo, ctx: DispenserCtx): void {
  const { st, chores, galonSold, tokenSold, galonStock, tokenQuota, occupiedCount, galonPay, canRefillCommunal, galonSellPrice, galonRestockCost, tokenSellPrice, tokenRestockCost } = ctx;
  document.getElementById('btn-kios-buy-galon')?.addEventListener('click', () => {
    if (st.money < galonRestockCost) {
      sfx.playAlert();
      host.toast(`Saldo belum cukup ${formatRupiah(galonRestockCost)} untuk kulakan galon!`, 'warn');
      return;
    }
    st.money -= galonRestockCost;
    st.galonStock = (st.galonStock ?? 0) + 5;
    if (galonRestockCost > 0) host.logBankTx('Kulakan 5 Galon Air Minum (Kios Teras)', -galonRestockCost, 'belanja');
    sfx.playCash();
    host.toast(`Stok +5 galon masuk! Total stok sekarang: ${st.galonStock} galon.`);
    host.syncAndSave();
    performDispenserInteraction(host, target);
  });
  document.getElementById('btn-kios-buy-token')?.addEventListener('click', () => {
    if (st.money < tokenRestockCost) {
      sfx.playAlert();
      host.toast(`Saldo belum cukup ${formatRupiah(tokenRestockCost)} untuk isi kuota token!`, 'warn');
      return;
    }
    st.money -= tokenRestockCost;
    st.tokenQuota = (st.tokenQuota ?? 0) + 5;
    if (tokenRestockCost > 0) host.logBankTx('Isi Saldo Agen 5 Kuota Token PLN', -tokenRestockCost, 'belanja');
    sfx.playCash();
    host.toast(`Kuota +5 token PLN aktif! Total kuota sekarang: ${st.tokenQuota} transaksi.`);
    host.syncAndSave();
    performDispenserInteraction(host, target);
  });
  document.getElementById('btn-kios-refill')?.addEventListener('click', () => {
    if (!canRefillCommunal) return;
    host.closeModal();
    host.openQuickRepairMinigame(
      '💧 Isi Ulang Galon Bersama',
      `Ketuk saat jarum di zona hijau untuk ganti galon bersama (+${formatRupiah(galonPay)} & +0,06★ Rating)!`,
      () => {
        chores.galonRefilled = true;
        if (!st.testMode) {
          st.galonStock = Math.max(0, (st.galonStock ?? 0) - 1);
        }
        st.money += galonPay;
        st.totalEarned += galonPay;
        host.logBankTx('Iuran Galon Air Minum Bersama', galonPay, 'lainnya');
        host.clampRating(0.06, 'satisfaction');
        host.recordDailyActivity();
        for (const r of st.rooms) {
          if (r.tenant) host.adjustTenantSatisfaction(r.tenant, 4);
        }
        sfx.playCash();
        host.playPlayerGesture('celebrate', 0.9);
        host.spawnPlayerFeedback('cash');
        host.toast(`Galon terpasang! Terima iuran +${formatRupiah(galonPay)} & +0,06★ Rating.`);
        host.syncAndSave();
      }
    );
  });
  document.getElementById('btn-kios-galon')?.addEventListener('click', () => {
    if ((st.galonStock ?? 0) <= 0) {
      sfx.playAlert();
      host.toast('Stok galon habis! Kulakan dulu di tombol hijau ya.', 'warn');
      return;
    }
    if ((st.energy ?? 100) < 8) {
      sfx.playAlert();
      host.toast('Energi kurang untuk angkat galon! Ngopi dulu atau istirahat ya.', 'warn');
      return;
    }
    host.spendEnergy(8);
    st.galonStock = Math.max(0, (st.galonStock ?? 0) - 1);
    chores.galonSoldCount = galonSold + 1;
    st.money += galonSellPrice;
    st.totalEarned += galonSellPrice;
    host.logBankTx(`Jual Galon Teras (${chores.galonSoldCount}/4)`, galonSellPrice, 'lainnya');
    host.recordDailyActivity();
    sfx.playCash();
    host.playPlayerGesture('celebrate', 0.8);
    host.spawnPlayerFeedback('cash');
    host.toast(`Laris! Jual 1 galon (+${formatRupiah(galonSellPrice)}, sisa stok ${st.galonStock}).`);
    host.syncAndSave();
    host.closeModal();
  });
  document.getElementById('btn-kios-token')?.addEventListener('click', () => {
    if ((st.tokenQuota ?? 0) <= 0) {
      sfx.playAlert();
      host.toast('Kuota token PLN habis! Isi saldo agen dulu ya.', 'warn');
      return;
    }
    if ((st.energy ?? 100) < 6) {
      sfx.playAlert();
      host.toast('Energi kurang untuk layani token! Ngopi dulu atau istirahat ya.', 'warn');
      return;
    }
    host.spendEnergy(6);
    st.tokenQuota = Math.max(0, (st.tokenQuota ?? 0) - 1);
    chores.tokenSoldCount = tokenSold + 1;
    st.money += tokenSellPrice;
    st.totalEarned += tokenSellPrice;
    host.logBankTx(`Jual Token Listrik PLN (${chores.tokenSoldCount}/4)`, tokenSellPrice, 'lainnya');
    host.recordDailyActivity();
    sfx.playCash();
    host.playPlayerGesture('nod', 0.8);
    host.spawnPlayerFeedback('cash');
    host.toast(`Token PLN terjual (+${formatRupiah(tokenSellPrice)}, sisa kuota ${st.tokenQuota}).`);
    host.syncAndSave();
    host.closeModal();
  });
}

