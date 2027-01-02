import { BU_DEWI_HOURS, BU_DEWI_CLOSE_HOUR, isBuDewiPreparing } from '../../game/economy/businessHours.ts';
import { BU_DEWI_DEFAULT_DEADLINE_HOUR } from '../../game/economy/buDewiErrand.ts';
import { supplySpecial, warungSpecial } from '../../game/sideZone/warungSpecial.ts';
import { openWarungChat } from '../dialogue/warungChat.ts';
import type { DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';
// Modal "Warung Pecel Bu Dewi": panel warung seberang kos — jajan untuk isi
// energi Juragan, beli & bungkus titipan anak kos, plus pintu cerita pribadi
// Bu Dewi. Saat warung tutup (di luar 17.00–23.00) tampil kartu "Warung
// Tutup". Dipindah dari `main.ts` supaya modal punya modul sendiri.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { formatHeartMeter, getNpcAffinity } from '../../story/friendship.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Anak kos di kamar tertentu (bagian `RoomState` yang dipakai modal warung). */
export type WarungTenant = NonNullable<NonNullable<GameState['rooms'][number]['tenant']>>;

/** Bagian `JuraganKosGame` yang dipakai modal Warung Pecel Bu Dewi. */
export interface BuDewiWarungModalHost {
  currentState(): GameState;
  isBuDewiOpen(): boolean;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  adjustTenantSatisfaction(t: WarungTenant, delta: number): void;
  /** Buka ulang modal warung (mis. setelah jajan, energi berubah). */
  openBuDewiWarungModal(): void;
  openRpgDialogue(config: DialogueOpenConfig): void;
  /** Obrolan cerita pribadi Bu Dewi (episode 1–3). */
  openBuDewiStoryEpisode(ep: number): void;
  /** Dialog kasih bingkisan & Heart Events Bu Dewi. */
  openBuDewiGiftDialogue(): void;
  playWarungAction?(action: 'meal' | 'drink' | 'takeaway'): boolean;
  spawnPlayerFeedback(kind: 'sparkle'): void;
}

/** Panel Warung Pecel Bu Dewi: tutup di luar jam buka, titipan, & menu jajan. */
export function openBuDewiWarungModal(host: BuDewiWarungModalHost): void {
  const st = host.currentState();
  const showAction = (action: 'meal' | 'drink' | 'takeaway') => {
    if (!host.playWarungAction?.(action)) return false;
    host.elModalBody.innerHTML = '<button class="btn-primary" id="warung-skip">Lewati ›</button>';
    const skip = host.elModalBody.querySelector<HTMLButtonElement>('#warung-skip');
    skip?.addEventListener('click', () => host.closeModal());
    skip?.focus({ preventScroll: true });
    return true;
  };
  if (!host.isBuDewiOpen()) {
    const preparing = isBuDewiPreparing(st.timeOfDay);
    const tonight = st.timeOfDay >= BU_DEWI_CLOSE_HOUR;
    const h = Math.floor(((st.timeOfDay % 24) + 24) % 24);
    const m = Math.floor((((st.timeOfDay % 1) + 1) % 1) * 60);
    const clockStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    host.openModal(
      preparing ? '🍳 Bu Dewi sedang bersiap' : '🌙 Warung Pecel Bu Dewi',
      `
          <div style="text-align:center;padding:12px 6px;">
            <div style="font-size:38px;margin-bottom:8px;">🏮</div>
            <div style="font-size:15px;font-weight:800;color:#b91c1c;margin-bottom:6px;">${preparing ? 'Sebentar lagi buka' : 'Warung tutup'}</div>
            <div style="font-size:13px;color:#475569;line-height:1.5;margin-bottom:14px;">
              Sekarang pukul <b>${clockStr}</b>.<br/>
              Jam layanan <b>${BU_DEWI_HOURS}</b>.<br/>
              ${preparing ? 'Bu Dewi sedang menyiapkan dagangan. Tunggu sebentar ya, Juragan!' : tonight ? 'Pesanan hari ini sudah selesai. Mampir besok sore ya!' : 'Mampir nanti sore ya, Juragan!'}
            </div>
            <button id="btn-budewi-closed-ok" class="btn-primary" style="width:100%;">Oke, Bu</button>
          </div>
        `
    );
    document.getElementById('btn-budewi-closed-ok')?.addEventListener('click', () => host.closeModal());
    return;
  }

  const specialDay = st.day;
  const special = warungSpecial(st);
  const supplyHtml = special.done
    ? `<p>🍽️ ${special.name} sudah tersaji. Terima kasih, Juragan!</p>`
    : `<div class="dialog-bubble"><b>🍽️ Pesanan hari ini · ${special.name}</b><br>
      ${special.ingredients} (kualitas biasa) · +${formatRupiah(special.price)} dan +2 kepuasan penghuni
      ${special.recipeBonus ? '<br>Termasuk bonus resep Mbah Darmi +' + formatRupiah(special.recipeBonus) : ''}
      <button id="btn-supply-special" class="btn-success" style="width:100%" ${special.ready ? '' : 'disabled'}>
      ${special.ready ? 'Serahkan dari Tas' : 'Belum lengkap · ' + (special.fishCount < 1 ? 'Mancing di danau' : 'Panen di kebun')}</button></div>`;

  const rawOrder = st.buDewiOrder;
  const order = rawOrder && rawOrder.status !== 'pending_wa' ? rawOrder : null;
  const menu = [
    { id: 'ayam', label: '🍗 Pecel Ayam + Nasi', price: 18_000, energy: 45 },
    { id: 'lele', label: '🐟 Pecel Lele + Nasi', price: 15_000, energy: 38 },
    { id: 'usus', label: '🍢 Sate Usus (3 tusuk)', price: 10_000, energy: 24 },
    { id: 'kulit', label: '🍢 Sate Kulit Ayam (3 tusuk)', price: 11_000, energy: 26 },
    { id: 'esteh', label: '🧊 Es Teh Manis', price: 5_000, energy: 16 },
    { id: 'kopi', label: '☕ Kopi Panas', price: 6_000, energy: 22 },
    { id: 'susu', label: '🥛 Susu Hangat', price: 7_000, energy: 25 },
  ];

  const errandHtml =
    order && !order.pickedUp
      ? `
          <div style="background:#fff7ed;border:2px solid #f97316;border-radius:12px;padding:10px;margin-bottom:12px;">
            <div style="font-size:12.5px;font-weight:800;color:#c2410c;margin-bottom:4px;">📦 Titipan Anak Kos (${order.tenantName})</div>
            <div style="font-size:12.5px;color:#334155;margin-bottom:8px;">
              Pesanan: <b>${order.itemLabel}</b> · Harga: <b>${formatRupiah(order.cost)}</b> (${
                order.paidUpfront
                  ? `uang makan sudah dititip di muka · antar dapat tip <b>${formatRupiah(order.tip)}</b>`
                  : `diganti + tip <b>${formatRupiah(order.tip)}</b>`
              })
            </div>
            <button id="btn-budewi-errand" class="btn-primary" style="width:100%;">
              🍢 Beli & Bungkus Titipan ${order.tenantName} (${formatRupiah(order.cost)})
            </button>
          </div>
        `
      : order && order.pickedUp
        ? `
            <div style="background:#ecfdf5;border:1px solid #86efac;border-radius:10px;padding:8px 10px;margin-bottom:10px;font-size:12px;color:#166534;font-weight:700;">
              ✅ Bungkusan ${order.itemLabel} sudah dibawa! Antar balik ke ${order.tenantName} di kos ya.
            </div>
          `
        : '';

  const curEnergy = Math.floor(st.energy ?? 100);
  const full = curEnergy >= 100;
  const validVisit = () => host.currentState() === st && st.day === specialDay && host.isBuDewiOpen();
  const itemsHtml = menu
    .map(
      (m) => `
          <div class="shop-item" style="padding:8px 10px;">
            <div>
              <strong>${m.label}</strong>
              <div style="font-size:11.5px;color:#15803d;font-weight:700;">${full ? 'Energi penuh' : `+${Math.min(m.energy, 100 - curEnergy)}⚡ Energi`}</div>
            </div>
            <button class="btn-primary btn-budewi-buy" data-id="${m.id}" ${full ? 'disabled' : ''} style="padding:6px 10px;font-size:12px;">
              Beli (${formatRupiah(m.price)})
            </button>
          </div>
        `
    )
    .join('');

  const spDewi = ensureStoryProgress(st);
  const dewiEp = spDewi.buDewiEpisode ?? 0;
  const dewiMinDays = [2, 6, 11];
  const dewiStoryReady = dewiEp < 3 && st.day >= dewiMinDays[dewiEp];
  const dewiStoryHtml = dewiStoryReady
    ? `
        <button id="btn-budewi-story" class="btn-warn" style="width:100%;margin-bottom:10px;font-weight:800;">
          💬 Ngobrol Cerita Pribadi Bu Dewi (Episode ${dewiEp + 1}/3)
        </button>
      `
    : '';

  const dewiHearts = formatHeartMeter(getNpcAffinity(st, 'bu_dewi'));
  const dewiGiftHtml = `
    <button id="btn-budewi-gift" class="btn-success" style="width:100%;margin-bottom:10px;font-weight:800;">
      💝 Beri Bingkisan ke Bu Dewi (Kedekatan ${dewiHearts})
    </button>
  `;

  host.openModal(
    '🍢 Warung Pecel Bu Dewi',
    `
        <div class="dialog-bubble" style="margin-bottom:10px;">
          <small style="display:block;margin-bottom:5px">Buka ${BU_DEWI_HOURS}${st.timeOfDay >= BU_DEWI_CLOSE_HOUR - 0.5 ? ' · Sebentar lagi tutup' : ''}</small>
          <b>Bu Dewi:</b> "Monggo Juragan! Baru goreng ayam & bakar sate usus hangat nih. Mau makan buat isi energi (sekarang <b>${curEnergy}%⚡</b>) atau beli titipan anak kos?"
        </div>
        ${errandHtml}
        <button id="btn-budewi-chat" class="btn-success" style="width:100%;margin-bottom:10px;">Ngobrol sebentar sama Bu Dewi</button>
        ${dewiStoryHtml}
        ${dewiGiftHtml}
        ${supplyHtml}
        <div style="font-size:12px;font-weight:800;color:#9a3412;margin-bottom:6px;">🍽️ Jajan Sendiri (Isi Energi Juragan):</div>
        <div class="shop-list">${itemsHtml}</div>
      `
  );

  document.getElementById('btn-supply-special')?.addEventListener('click', () => {
    const live = host.currentState();
    if (!host.isBuDewiOpen() || live !== st || live.day !== specialDay) return;
    const result = supplySpecial(live);
    if (!result) return host.openBuDewiWarungModal();
    for (const room of live.rooms) if (room.tenant) host.adjustTenantSatisfaction(room.tenant, 2);
    host.logBankTx(result.name + ' · Bu Dewi', result.price, 'usaha');
    host.syncAndSave();
    sfx.playCash();
    host.openBuDewiWarungModal();
    const resident = live.rooms.find(r => r.tenant)?.tenant;
    host.toast('+' + formatRupiah(result.price) + (resident ? ' · ' + resident.name + ' “Enak, besok masak lagi ya!”' : ' · Terima kasih, Juragan!'));
  });
  document.getElementById('btn-budewi-chat')?.addEventListener('click', () => {
    openWarungChat(host, st.day);
  });

  document.getElementById('btn-budewi-story')?.addEventListener('click', () => {
    host.openBuDewiStoryEpisode(dewiEp);
  });

  document.getElementById('btn-budewi-gift')?.addEventListener('click', () => {
    host.openBuDewiGiftDialogue();
  });

  document.getElementById('btn-budewi-errand')?.addEventListener('click', () => {
    if (!validVisit() || !order || st.buDewiOrder !== order || order.pickedUp || order.day !== st.day) return;
    if (st.timeOfDay >= (order.deadlineHour ?? BU_DEWI_DEFAULT_DEADLINE_HOUR)) {
      host.toast('Batas pembelian titipan sudah lewat.', 'warn');
      return;
    }
    const live = host.currentState();
    if (live.money < order.cost) {
      sfx.playAlert();
      host.toast(`Uang kurang! Butuh ${formatRupiah(order.cost)} buat beli titipan ${order.tenantName}.`, 'danger');
      return;
    }
    live.money -= order.cost;
    order.pickedUp = true;
    host.logBankTx(`Beli titipan Bu Dewi (${order.tenantName})`, -order.cost, 'usaha');
    sfx.playSizzle('fry');
    sfx.playCash();

    host.toast(`Bu Dewi: "Ini bungkusannya Juragan!" Antar ${order.itemLabel} ke ${order.tenantName} sebelum jam tidur (21:30).`);
    host.syncAndSave();
    if (!showAction('takeaway')) host.closeModal();
  });

  host.elModalBody.querySelectorAll<HTMLButtonElement>('.btn-budewi-buy').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = menu.find((x) => x.id === btn.dataset.id);
      if (!item || !validVisit() || !host.elModalBody.contains(btn)) return;
      const gain = Math.min(item.energy, 100 - (st.energy ?? 100));
      if (gain <= 0) return;
      const live = host.currentState();
      if (live.money < item.price) {
        sfx.playAlert();
        host.toast(`Uang kurang! Butuh ${formatRupiah(item.price)}.`, 'danger');
        return;
      }
      live.money -= item.price;
      live.totalSpent = (live.totalSpent ?? 0) + item.price;
      live.energy = (live.energy ?? 100) + gain;
      host.logBankTx(`Jajan Warung Bu Dewi: ${item.label}`, -item.price, 'belanja');
      sfx.playSizzle('fry');
      sfx.playBell();

      host.toast(`Mantap! Makan ${item.label} di Warung Bu Dewi (+${Math.ceil(gain)}⚡ Energi -> ${Math.round(live.energy)}%).`);
      host.syncAndSave();
      if (!showAction(['esteh', 'kopi', 'susu'].includes(item.id) ? 'drink' : 'meal')) {
        host.spawnPlayerFeedback('sparkle');
        host.openBuDewiWarungModal();
      }
    });
  });
}
