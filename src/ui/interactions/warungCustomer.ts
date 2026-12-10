import { sfx } from '../../audio';
import { formatRp as formatRupiah } from '../../data/data';
import { hasSuppliesInStock } from '../../data/economyConfig';
import { getWarungOrderSpec } from '../../game/economy/warungOrders';
import type { GameState, WarungCustomer } from '../../types';

export interface WarungCustomerHost {
  readonly state: GameState;
  readonly modalOpen: boolean;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureWarung(): NonNullable<GameState['warung']>;
  openModal(title: string, bodyHtml: string): void;
  openWarungCashierModal(slotIdx: number, cust: WarungCustomer, cookTip?: number): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Menangani interaksi klik pelanggan Warung Pecel Bu Dewi (antar pesanan / kasir). */
export function handleWarungCustomerInteraction(host: WarungCustomerHost, slotIdx: number): void {
  const w = host.ensureWarung();
  const cust = w.customers[slotIdx];
  if (!cust) return;
  const risk = host.ensureRisk();
  if (!hasSuppliesInStock(risk.warungSupplies, 1, host.state.testMode)) {
    sfx.playAlert();
    host.toast('Stok bahan baku Warung habis! Beli stok dulu di HP → Bank.', 'warn');
    return;
  }

  const spec = getWarungOrderSpec(cust.itemName);
  let cookState: 'raw' | 'cooking' | 'done' | 'burnt' = 'raw';
  let cookPct = 0; // 0..100; Golden perfect zone = 68..90!
  let flipped = false;
  let perfectCook = false;
  let hasRice = false;
  let hasSambal = false;
  let hasDrink = false;
  let cookTimer: number | null = null;

  const stopCookTimer = () => {
    if (cookTimer !== null) {
      window.clearInterval(cookTimer);
      cookTimer = null;
    }
  };

  const updateCookBarDom = () => {
    const fill = document.getElementById('wcook-fill') as HTMLElement | null;
    const lbl = document.getElementById('wcook-status') as HTMLElement | null;
    const liftBtn = document.getElementById('btn-wcook-lift') as HTMLButtonElement | null;
    if (!fill || !lbl) {
      stopCookTimer();
      return;
    }
    const pct = Math.min(100, Math.round(cookPct));
    fill.style.width = `${pct}%`;
    if (pct < 40) {
      fill.style.background = '#f59e0b';
      lbl.textContent = spec.isGrill ? `🔥 Membakar (${pct}%) — Kipas & balik biar rata!` : `🍳 Menggoreng (${pct}%) — Minyak mendesis...`;
    } else if (pct < 68) {
      fill.style.background = '#fb923c';
      lbl.textContent = flipped ? `🔥 Hampir matang (${pct}%) — Siap angkat di zona emas!` : `🔄 Balik lauk dulu (${pct}%) biar matang merata!`;
    } else if (pct <= 90) {
      fill.style.background = '#22c55e';
      lbl.textContent = `✨ MATANG EMAS (${pct}%) — ANGKAT SEKARANG!`;
      if (liftBtn) {
        liftBtn.className = 'btn-primary';
        liftBtn.textContent = spec.isGrill ? '🍢 Angkat Sate Matang!' : '🍳 Angkat dari Wajan!';
      }
    } else {
      cookState = 'burnt';
      stopCookTimer();
      sfx.playAlert();
      renderKitchen();
    }
  };

  const startCookingLoop = () => {
    stopCookTimer();
    cookState = 'cooking';
    cookPct = 8;
    flipped = false;
    sfx.playSizzle('fry');
    let sizzleTick = 0;
    cookTimer = window.setInterval(() => {
      if (!host.modalOpen) {
        stopCookTimer();
        return;
      }
      // Grill cooks slightly slower until fanned; frying oil cooks steadily
      cookPct += spec.isGrill ? 2.2 : 3.2;
      sizzleTick += 1;
      if (sizzleTick % 9 === 0) sfx.playSizzle('fry');
      updateCookBarDom();
    }, 120);
  };

  const renderKitchen = () => {
    const allReady = cookState === 'done' && hasRice && hasSambal && hasDrink;
    const cookVisual =
      cookState === 'raw'
        ? `
          <div style="font-size:12.5px;color:#78350f;margin-bottom:8px;">
            ${spec.isGrill ? `Arang menyala! Taruh <b>${spec.mainLabel}</b> mentah ke panggangan.` : `Minyak wajan panas! Masukkan <b>${spec.mainLabel}</b> mentah ke wajan.`}
          </div>
          <button id="btn-wcook-start" class="btn-primary" style="width:100%;">
            ${spec.isGrill ? `🍢 Taruh ${spec.mainLabel} di Panggangan` : `🥩 Masukkan ${spec.mainLabel} ke Wajan`}
          </button>
        `
        : cookState === 'cooking'
          ? `
            <div id="wcook-status" style="font-size:12px;font-weight:700;color:#9a3412;margin-bottom:6px;">
              ${spec.isGrill ? '🔥 Membakar...' : '🍳 Menggoreng...'}
            </div>
            <div style="position:relative;height:18px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:8px;border:1px solid #cbd5e1;">
              <div style="position:absolute;left:68%;width:22%;top:0;bottom:0;background:rgba(34,197,94,0.32);border-left:2px dashed #16a34a;border-right:2px dashed #dc2626;z-index:2;"></div>
              <div id="wcook-fill" style="height:100%;width:${Math.round(cookPct)}%;background:#f59e0b;transition:width 0.1s linear;"></div>
            </div>
            <div style="display:flex;gap:6px;">
              ${spec.isGrill ? `<button id="btn-wcook-fan" class="btn-secondary" style="flex:1;">💨 Kipas Arang</button>` : ''}
              <button id="btn-wcook-flip" class="btn-secondary" style="flex:1;" ${flipped ? 'disabled' : ''}>${flipped ? '✅ Sudah Dibalik' : '🔄 Balik Lauk'}</button>
              <button id="btn-wcook-lift" class="btn-secondary" style="flex:1;">🍳 Angkat</button>
            </div>
          `
          : cookState === 'burnt'
            ? `
              <div style="font-size:12.5px;font-weight:700;color:#dc2626;margin-bottom:8px;">
                🖤 Yah gosong! Kelamaan di ${spec.isGrill ? 'panggangan' : 'wajan'}. Buang & masak ulang yang baru!
              </div>
              <button id="btn-wcook-retry" class="btn-primary" style="width:100%;">🔄 Masak Ulang ${spec.mainLabel}</button>
            `
            : `
              <div style="font-size:13px;font-weight:800;color:#15803d;">
                ✅ ${spec.mainLabel} Matang! ${perfectCook ? '⭐ Kematangan Emas Sempurna (+Rp 3.000 Tip!)' : '(Cukup matang)'}
              </div>
            `;

    host.openModal(
      `🔥 Masak Warung Tenda — ${cust.name}`,
      `
        <div class="dialog-bubble" style="margin-bottom:8px;">
          <b>${cust.name}:</b> "Bang/Mbak, pesan <b>${cust.itemName}</b> ya!"
        </div>
        <div style="background:#fff7ed;border:2px solid #fdba74;border-radius:12px;padding:10px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#c2410c;margin-bottom:6px;">
            ${spec.isGrill ? '🔥 Stasiun 1: Panggangan Arang Sate' : '🍳 Stasiun 1: Wajan Minyak Panas'}
          </div>
          ${cookVisual}
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:6px;">🍽️ Stasiun 2: Susun Piring & Seduh Minuman</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
            <button id="btn-w-rice" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasRice ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasRice ? '✅' : '🍚'} Nasi Putih</button>
            <button id="btn-w-sambal" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasSambal ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasSambal ? '✅' : '🌶️'} ${spec.isGrill ? 'Sambal Kecap' : 'Ulek Sambal'}</button>
            <button id="btn-w-drink" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasDrink ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasDrink ? '✅' : ''} ${spec.drinkLabel}</button>
          </div>
        </div>
        <button id="btn-warung-serve" class="${allReady ? 'btn-primary' : 'btn-secondary'}" style="width:100%;" ${allReady ? '' : 'disabled'}>
          ${allReady ? `🍽️ Sajikan & Lanjut Kasir (${formatRupiah(cust.price + (perfectCook ? 3_000 : 0))})` : 'Masak lauk + siapkan nasi, sambal & minuman dulu'}
        </button>
      `
    );

    document.getElementById('btn-wcook-start')?.addEventListener('click', () => {
      startCookingLoop();
      renderKitchen();
    });
    document.getElementById('btn-wcook-retry')?.addEventListener('click', () => {
      startCookingLoop();
      renderKitchen();
    });
    document.getElementById('btn-wcook-fan')?.addEventListener('click', () => {
      cookPct = Math.min(95, cookPct + 9);
      sfx.playSizzle('fan');
      updateCookBarDom();
    });
    document.getElementById('btn-wcook-flip')?.addEventListener('click', () => {
      flipped = true;
      sfx.playSizzle('fry');
      renderKitchen();
    });
    document.getElementById('btn-wcook-lift')?.addEventListener('click', () => {
      if (cookPct < 55) {
        sfx.playAlert();
        host.toast('Masih mentah! Tunggu sampai masuk zona hijau/emas (68–90%).', 'warn');
        return;
      }
      stopCookTimer();
      perfectCook = cookPct >= 68 && cookPct <= 90 && flipped;
      cookState = 'done';
      sfx.playBell();
      renderKitchen();
    });
    document.getElementById('btn-w-rice')?.addEventListener('click', () => {
      if (!hasRice) {
        hasRice = true;
        sfx.playPlace();
        renderKitchen();
      }
    });
    document.getElementById('btn-w-sambal')?.addEventListener('click', () => {
      if (!hasSambal) {
        hasSambal = true;
        sfx.playPlace();
        renderKitchen();
      }
    });
    document.getElementById('btn-w-drink')?.addEventListener('click', () => {
      if (!hasDrink) {
        hasDrink = true;
        sfx.playPlace();
        renderKitchen();
      }
    });
    document.getElementById('btn-warung-serve')?.addEventListener('click', () => {
      if (!allReady) return;
      stopCookTimer();
      sfx.playClick();
      host.openWarungCashierModal(slotIdx, cust, perfectCook ? 3_000 : 0);
    });
  };

  renderKitchen();
}
