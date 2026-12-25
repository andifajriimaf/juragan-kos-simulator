// Modal informasi ruko Pasar RT 04 yang sedang tutup: membedakan "Toko Belum Buka"
// (sebelum jam buka) dan "Toko Sudah Tutup" (sudah lewat jam tutup), lengkap dengan
// jam operasional & jam buka berikutnya.

import type { GameState, MarketShopId } from '../../types.ts';
import {
  MARKET_SHOP_INFO,
  formatMarketHour,
  formatMarketShopHours,
  getMarketShopStatus,
} from '../../game/sideZone/marketHours.ts';

export interface MarketShopClosedModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
}

/** Kartu "Toko Belum Buka / Toko Sudah Tutup" untuk ruko `shop` yang sedang tutup. */
export function openMarketShopClosedModal(host: MarketShopClosedModalHost, shop: MarketShopId): void {
  const st = host.currentState();
  const info = MARKET_SHOP_INFO[shop];
  const status = getMarketShopStatus(shop, st.timeOfDay);
  const clockStr = formatMarketHour(st.timeOfDay);
  const openStr = formatMarketHour(info.openHour);
  const hoursStr = formatMarketShopHours(shop);
  const isBeforeOpen = status === 'belum_buka';
  const heading = isBeforeOpen ? 'Toko Belum Buka' : 'Toko Sudah Tutup';
  const note = isBeforeOpen
    ? `Penjaga toko belum datang. <b>${info.name}</b> baru buka pukul <b>${openStr}</b>.`
    : `Penjaga toko sudah pulang. <b>${info.name}</b> buka lagi besok pukul <b>${openStr}</b>.`;
  const closingLine = isBeforeOpen
    ? 'Mampir lagi saat jam buka ya, Juragan!'
    : 'Mampir lagi besok pagi ya, Juragan!';

  host.openModal(
    `🌙 ${info.name} — TUTUP`,
    `
      <div style="text-align:center;padding:12px 6px;">
        <div style="font-size:38px;margin-bottom:8px;">${info.emoji}</div>
        <div style="font-size:15px;font-weight:800;color:#b91c1c;margin-bottom:6px;">${heading}</div>
        <div style="font-size:13px;color:#475569;line-height:1.5;margin-bottom:14px;">
          Sekarang jam <b>${clockStr}</b>.<br/>
          ${note}<br/>
          Jam buka ${info.name}: <b>${hoursStr}</b>.<br/>
          ${closingLine}
        </div>
        <button id="btn-market-closed-ok" type="button" class="btn-primary" style="width:100%;">Oke, Nanti Kembali</button>
      </div>
    `
  );
  document.getElementById('btn-market-closed-ok')?.addEventListener('click', () => host.closeModal());
}
