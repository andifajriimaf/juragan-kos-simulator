import { sfx } from '../../audio';
import type { applyRatingDelta } from '../../data/economyConfig';
import type { GameState, RoomState } from '../../types';

export interface DramaMediationHost {
  readonly state: GameState;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  addCariKosReview(author: string, stars: number, text: string, tag: string): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Membuka modal mediasi drama antar anak kos (masak bareng / konflik harian). */
export function openDramaMediationDialog(host: DramaMediationHost, room: RoomState): void {
  const drama = host.state.activeDrama;
  if (!drama || drama.resolved) return;
  const isPositive = drama.kind === 'masak_bareng';
  host.openModal(
    `Mediasi Drama: ${drama.title}`,
    `
      <div class="dialog-bubble" style="margin-bottom:12px;">
        <b>${drama.title}</b><br/>${drama.desc}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button id="btn-drama-a" class="btn-primary" style="text-align:left;padding:10px 12px;">
          <b>${isPositive ? 'Ikut Nimbrung & Sumbang Telur/Kopi (-Rp 15.000)' : 'Damaikan dengan Bijak & Buat Jadwal Adil'}</b><br/>
          <span style="font-size:11.5px;opacity:0.9;">${isPositive ? 'Semua anak kos makin akrab (+12% kepuasan, +0,12★)' : 'Win-win solution (+8% kepuasan semua, +0,08★)'}</span>
        </button>
        <button id="btn-drama-b" class="btn-secondary" style="text-align:left;padding:10px 12px;">
          <b>${isPositive ? 'Izinkan Pakai Halaman (Gratis)' : 'Tegur Tegas Sesuai Tata Tertib Kos'}</b><br/>
          <span style="font-size:11.5px;opacity:0.85;">${isPositive ? 'Tetap ramah tanpa keluar biaya (+5% kepuasan, +0,05★)' : 'Kos jadi tertib (+0,06★, kepuasan pelaku -5%)'}</span>
        </button>
      </div>
    `
  );

  const resolve = (choice: 'a' | 'b') => {
    if (choice === 'a' && isPositive) {
      if (host.state.money < 15_000) {
        sfx.playAlert();
        host.toast('Saldo kurang Rp 15.000 untuk ikut patungan.', 'danger');
        return;
      }
      host.state.money -= 15_000;
      host.logBankTx('Patungan Masak Bareng Anak Kos', -15_000, 'lainnya');
      host.state.rooms.forEach((r) => {
        if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 12);
      });
      host.clampRating(0.12);
      host.addCariKosReview(
        drama.tenantA,
        5,
        `Juragan ikut patungan masak bareng di halaman, serasa keluarga sendiri!`,
        'Suasana Akrab'
      );
    } else if (choice === 'a') {
      host.state.rooms.forEach((r) => {
        if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 8);
      });
      host.clampRating(0.08);
      host.addCariKosReview(
        drama.tenantB,
        5,
        `Kemarin sempat ada drama ${drama.title.toLowerCase()}, tapi Juragan nengahin dengan adil.`,
        'Juragan Bijak'
      );
    } else if (isPositive) {
      host.state.rooms.forEach((r) => {
        if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 5);
      });
      host.clampRating(0.05);
    } else {
      if (room.tenant) room.tenant.satisfaction = Math.max(20, (room.tenant.satisfaction ?? 80) - 5);
      host.clampRating(0.06);
      host.addCariKosReview(
        drama.tenantB,
        4,
        `Kosnya tertib banget, Juragan langsung tegas kalau ada yang bikin ribut.`,
        'Tertib'
      );
    }
    drama.resolved = true;
    host.recordWeeklyProgress('resolve_drama', 1);
    sfx.playCash();
    host.closeModal();
    host.toast(`Drama "${drama.title}" berhasil diselesaikan!`);
    host.syncAndSave();
  };

  document.getElementById('btn-drama-a')?.addEventListener('click', () => resolve('a'));
  document.getElementById('btn-drama-b')?.addEventListener('click', () => resolve('b'));
}
