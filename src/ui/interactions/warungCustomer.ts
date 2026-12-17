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
    host.toast('Stok bahan baku Warung habis! Beli stok dulu di HP → m-Banking.', 'warn');
    return;
  }

  const spec = getWarungOrderSpec(cust.itemName);
  new WarungCookSession(host, slotIdx, cust, spec).renderKitchen();
}

class WarungCookSession {
  private cookState: 'raw' | 'cooking' | 'done' | 'burnt' = 'raw';
  private cookPct = 0; // 0..100; Golden perfect zone = 68..90!
  private flipped = false;
  private perfectCook = false;
  private hasRice = false;
  private hasSambal = false;
  private hasDrink = false;
  private cookTimer: number | null = null;

  constructor(
    private readonly host: WarungCustomerHost,
    private readonly slotIdx: number,
    private readonly cust: WarungCustomer,
    private readonly spec: ReturnType<typeof getWarungOrderSpec>
  ) {}


  private stopCookTimer(): void {
    if (this.cookTimer !== null) {
      window.clearInterval(this.cookTimer);
      this.cookTimer = null;
    }
  }

  private updateCookBarDom(): void {
    const fill = document.getElementById('wcook-fill') as HTMLElement | null;
    const lbl = document.getElementById('wcook-status') as HTMLElement | null;
    const liftBtn = document.getElementById('btn-wcook-lift') as HTMLButtonElement | null;
    if (!fill || !lbl) {
      this.stopCookTimer();
      return;
    }
    const pct = Math.min(100, Math.round(this.cookPct));
    fill.style.width = `${pct}%`;
    if (pct < 40) {
      fill.style.background = '#f59e0b';
      lbl.textContent = this.spec.isGrill ? `🔥 Membakar (${pct}%) — Kipas & balik biar rata!` : `🍳 Menggoreng (${pct}%) — Minyak mendesis...`;
    } else if (pct < 68) {
      fill.style.background = '#fb923c';
      lbl.textContent = this.flipped ? `🔥 Hampir matang (${pct}%) — Siap angkat di zona emas!` : `🔄 Balik lauk dulu (${pct}%) biar matang merata!`;
    } else if (pct <= 90) {
      fill.style.background = '#22c55e';
      lbl.textContent = `✨ MATANG EMAS (${pct}%) — ANGKAT SEKARANG!`;
      if (liftBtn) {
        liftBtn.className = 'btn-primary';
        liftBtn.textContent = this.spec.isGrill ? '🍢 Angkat Sate Matang!' : '🍳 Angkat dari Wajan!';
      }
    } else {
      this.cookState = 'burnt';
      this.stopCookTimer();
      sfx.playAlert();
      this.renderKitchen();
    }
  }

  private startCookingLoop(): void {
    this.stopCookTimer();
    this.cookState = 'cooking';
    this.cookPct = 8;
    this.flipped = false;
    sfx.playSizzle('fry');
    let sizzleTick = 0;
    this.cookTimer = window.setInterval(() => {
      if (!this.host.modalOpen) {
        this.stopCookTimer();
        return;
      }
      // Grill cooks slightly slower until fanned; frying oil cooks steadily
      this.cookPct += this.spec.isGrill ? 2.2 : 3.2;
      sizzleTick += 1;
      if (sizzleTick % 9 === 0) sfx.playSizzle('fry');
      this.updateCookBarDom();
    }, 120);
  }

  renderKitchen(): void {
    const allReady = this.cookState === 'done' && this.hasRice && this.hasSambal && this.hasDrink;
    const cookVisual =
      this.cookState === 'raw'
        ? `
          <div style="font-size:12.5px;color:#78350f;margin-bottom:8px;">
            ${this.spec.isGrill ? `Arang menyala! Taruh <b>${this.spec.mainLabel}</b> mentah ke panggangan.` : `Minyak wajan panas! Masukkan <b>${this.spec.mainLabel}</b> mentah ke wajan.`}
          </div>
          <button id="btn-wcook-start" class="btn-primary" style="width:100%;">
            ${this.spec.isGrill ? `🍢 Taruh ${this.spec.mainLabel} di Panggangan` : `🥩 Masukkan ${this.spec.mainLabel} ke Wajan`}
          </button>
        `
        : this.cookState === 'cooking'
          ? `
            <div id="wcook-status" style="font-size:12px;font-weight:700;color:#9a3412;margin-bottom:6px;">
              ${this.spec.isGrill ? '🔥 Membakar...' : '🍳 Menggoreng...'}
            </div>
            <div style="position:relative;height:18px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:8px;border:1px solid #cbd5e1;">
              <div style="position:absolute;left:68%;width:22%;top:0;bottom:0;background:rgba(34,197,94,0.32);border-left:2px dashed #16a34a;border-right:2px dashed #dc2626;z-index:2;"></div>
              <div id="wcook-fill" style="height:100%;width:${Math.round(this.cookPct)}%;background:#f59e0b;transition:width 0.1s linear;"></div>
            </div>
            <div style="display:flex;gap:6px;">
              ${this.spec.isGrill ? `<button id="btn-wcook-fan" class="btn-secondary" style="flex:1;">💨 Kipas Arang</button>` : ''}
              <button id="btn-wcook-flip" class="btn-secondary" style="flex:1;" ${this.flipped ? 'disabled' : ''}>${this.flipped ? '✅ Sudah Dibalik' : '🔄 Balik Lauk'}</button>
              <button id="btn-wcook-lift" class="btn-secondary" style="flex:1;">🍳 Angkat</button>
            </div>
          `
          : this.cookState === 'burnt'
            ? `
              <div style="font-size:12.5px;font-weight:700;color:#dc2626;margin-bottom:8px;">
                🖤 Yah gosong! Kelamaan di ${this.spec.isGrill ? 'panggangan' : 'wajan'}. Buang & masak ulang yang baru!
              </div>
              <button id="btn-wcook-retry" class="btn-primary" style="width:100%;">🔄 Masak Ulang ${this.spec.mainLabel}</button>
            `
            : `
              <div style="font-size:13px;font-weight:800;color:#15803d;">
                ✅ ${this.spec.mainLabel} Matang! ${this.perfectCook ? '⭐ Kematangan Emas Sempurna (+Rp 3.000 Tip!)' : '(Cukup matang)'}
              </div>
            `;

    this.host.openModal(
      `🔥 Masak Warung Tenda — ${this.cust.name}`,
      `
        <div class="dialog-bubble" style="margin-bottom:8px;">
          <b>${this.cust.name}:</b> "Bang/Mbak, pesan <b>${this.cust.itemName}</b> ya!"
        </div>
        <div style="background:#fff7ed;border:2px solid #fdba74;border-radius:12px;padding:10px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#c2410c;margin-bottom:6px;">
            ${this.spec.isGrill ? '🔥 Stasiun 1: Panggangan Arang Sate' : '🍳 Stasiun 1: Wajan Minyak Panas'}
          </div>
          ${cookVisual}
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px;margin-bottom:10px;">
          <div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:6px;">🍽️ Stasiun 2: Susun Piring & Seduh Minuman</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
            <button id="btn-w-rice" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${this.hasRice ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${this.hasRice ? '✅' : '🍚'} Nasi Putih</button>
            <button id="btn-w-sambal" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${this.hasSambal ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${this.hasSambal ? '✅' : '🌶️'} ${this.spec.isGrill ? 'Sambal Kecap' : 'Ulek Sambal'}</button>
            <button id="btn-w-drink" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${this.hasDrink ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${this.hasDrink ? '✅' : ''} ${this.spec.drinkLabel}</button>
          </div>
        </div>
        <button id="btn-warung-serve" class="${allReady ? 'btn-primary' : 'btn-secondary'}" style="width:100%;" ${allReady ? '' : 'disabled'}>
          ${allReady ? `🍽️ Sajikan & Lanjut Kasir (${formatRupiah(this.cust.price + (this.perfectCook ? 3_000 : 0))})` : 'Masak lauk + siapkan nasi, sambal & minuman dulu'}
        </button>
      `
    );

    document.getElementById('btn-wcook-start')?.addEventListener('click', () => {
      this.startCookingLoop();
      this.renderKitchen();
    });
    document.getElementById('btn-wcook-retry')?.addEventListener('click', () => {
      this.startCookingLoop();
      this.renderKitchen();
    });
    document.getElementById('btn-wcook-fan')?.addEventListener('click', () => {
      this.cookPct = Math.min(95, this.cookPct + 9);
      sfx.playSizzle('fan');
      this.updateCookBarDom();
    });
    document.getElementById('btn-wcook-flip')?.addEventListener('click', () => {
      this.flipped = true;
      sfx.playSizzle('fry');
      this.renderKitchen();
    });
    document.getElementById('btn-wcook-lift')?.addEventListener('click', () => {
      if (this.cookPct < 55) {
        sfx.playAlert();
        this.host.toast('Masih mentah! Tunggu sampai masuk zona hijau/emas (68–90%).', 'warn');
        return;
      }
      this.stopCookTimer();
      this.perfectCook = this.cookPct >= 68 && this.cookPct <= 90 && this.flipped;
      this.cookState = 'done';
      sfx.playBell();
      this.renderKitchen();
    });
    document.getElementById('btn-w-rice')?.addEventListener('click', () => {
      if (!this.hasRice) {
        this.hasRice = true;
        sfx.playPlace();
        this.renderKitchen();
      }
    });
    document.getElementById('btn-w-sambal')?.addEventListener('click', () => {
      if (!this.hasSambal) {
        this.hasSambal = true;
        sfx.playPlace();
        this.renderKitchen();
      }
    });
    document.getElementById('btn-w-drink')?.addEventListener('click', () => {
      if (!this.hasDrink) {
        this.hasDrink = true;
        sfx.playPlace();
        this.renderKitchen();
      }
    });
    document.getElementById('btn-warung-serve')?.addEventListener('click', () => {
      if (!allReady) return;
      this.stopCookTimer();
      sfx.playClick();
      this.host.openWarungCashierModal(this.slotIdx, this.cust, this.perfectCook ? 3_000 : 0);
    });
  };
}
