// Tampilan panduan onboarding lanjutan: kartu spotlight penghuni pertama,
// modal penjelasan siklus sewa & utang, panduan fitur baru terbuka, serta
// tombol "Lewati Prolog" di dialog pembuka. Logikanya ada di
// `src/game/core/onboardingGuide.ts`; modul ini hanya merender & mengikat klik.

import { sfx } from '../../audio/index.ts';
import { escapeHtml } from '../html.ts';
import {
  debtGuideFacts,
  firstTenantTutorialCard,
  rentCycleFacts,
  type DebtGuideKind,
  type FeatureGuideDef,
} from '../../game/core/onboardingGuide.ts';

/** Bagian game yang dipakai modal panduan onboarding. */
export interface OnboardingGuideHost {
  openModal(title: string, html: string): void;
  closeModal(): void;
  openPhone(tab: 'renovasi' | 'staf'): void;
  openSideBusinessModal(): void;
}

/** Kartu spotlight tutorial penghuni pertama (tidak memblokir kontrol pemain). */
export function renderFirstTenantGuideCard(
  stage: 'greet' | 'place',
  readyRooms: number[]
): string {
  const card = firstTenantTutorialCard(stage, readyRooms);
  return `
        <div class="onboarding-guide-card" role="dialog" aria-label="Panduan Penghuni Pertama">
          <div class="hud-tour-step">${escapeHtml(card.step)}</div>
          <div class="hud-tour-title">${escapeHtml(card.title)}</div>
          <p class="hud-tour-desc">${escapeHtml(card.desc)}</p>
          <div class="hud-tour-actions">
            <button type="button" class="btn-secondary" id="btn-onboarding-guide-skip">Lewati</button>
            <button type="button" class="btn-primary" id="btn-onboarding-guide-next">${escapeHtml(card.actionLabel)}</button>
          </div>
        </div>
      `;
}

/** Modal penjelasan siklus sewa tiap 10 hari (tampil sekali saat penghuni pertama masuk). */
export function showRentCycleGuideModal(host: OnboardingGuideHost): void {
  const facts = rentCycleFacts();
  host.openModal(
    '📅 Cara Kerja Sewa Kos',
    `
      <div class="dialog-bubble" style="margin-bottom:8px;">
        <strong>🗓️ Sewa ditagih tiap ${facts.cycleDays} hari</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Semua penghuni membayar di siklus yang sama: jatuh tempo hari ke-${facts.firstDueDay},
          ${facts.nextDueDay}, dan seterusnya. Nominal sewa tampil di kartu tiap kamar.
        </p>
      </div>
      <div class="dialog-bubble" style="margin-bottom:8px;">
        <strong>📱 Tagih lewat WA &amp; Tagihan Kos</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Saat tagihan jatuh tempo atau menunggak, buka <b>HP → WhatsApp</b> atau
          <b>HP → Tagihan</b> lalu kirim pengingat sekali ketuk. Penghuni yang ditagih
          baik-baik akan langsung transfer.
        </p>
      </div>
      <div class="dialog-bubble" style="margin-bottom:10px;">
        <strong>🏦 Uang masuk ke m-Banking</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Pembayaran sewa masuk ke saldo <b>m-Banking</b> di HP Juragan. Tunggakan
          lebih dari 15 hari membuat penghuni keluar—deposit 1 bulan jadi pengaman.
        </p>
      </div>
      <button id="btn-rent-guide-close" class="btn-primary" style="width:100%;">
        Mengerti, siap kelola sewa!
      </button>
    `
  );
  document.getElementById('btn-rent-guide-close')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

/** Modal penjelasan akibat uang habis ('minus') atau pinjaman aktif ('loan'). */
export function showDebtGuideModal(host: OnboardingGuideHost, kind: DebtGuideKind): void {
  const facts = debtGuideFacts();
  const title = kind === 'minus' ? '⚠️ Saldo Kas Minus!' : '🏦 Pinjaman Aktif';
  const body =
    kind === 'minus'
      ? `
      <div class="dialog-bubble" style="margin-bottom:8px;">
        <strong>⚠️ Kalau saldo m-Banking minus</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Listrik bisa diputus ${facts.powerCutDays} hari &amp; staf mogok bila gaji tertunggak.
          Kalau kas terus minus sampai masa kritis ${facts.criticalDays} hari, kos bisa
          bangkrut dan kamu harus memulai bab baru.
        </p>
      </div>
      <div class="dialog-bubble" style="margin-bottom:10px;">
        <strong>💡 Cara cepat menambah pemasukan</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Tagih sewa yang jatuh tempo lewat <b>WA / Tagihan</b>, selesaikan keluhan
          penghuni, atau ajukan pinjaman di <b>HP → m-Banking → Pinjaman</b>
          (bunga bank ${facts.bankInterestPct}%/bln, rentenir ${facts.sharkInterestPct}%/bln).
        </p>
      </div>
      `
      : `
      <div class="dialog-bubble" style="margin-bottom:8px;">
        <strong>🏦 Bunga pinjaman dihitung tiap bulan</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Bunga bank ${facts.bankInterestPct}%/bln dan rentenir ${facts.sharkInterestPct}%/bln
          dicatat tiap awal bulan (hari ke-31, 61, …). Cicil manual atau aktifkan
          auto-debit di <b>HP → m-Banking → Pinjaman</b>.
        </p>
      </div>
      <div class="dialog-bubble" style="margin-bottom:10px;">
        <strong>⚠️ Jangan sampai bangkrut</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">
          Utang yang menumpuk bersama kas minus berisiko bangkrut dalam masa kritis
          ${facts.criticalDays} hari. Jaga pemasukan sewa tetap lancar dan segera
          lunasi saat saldo m-Banking cukup.
        </p>
      </div>
      `;
  host.openModal(
    title,
    `
      ${body}
      <button id="btn-debt-guide-close" class="btn-primary" style="width:100%;">Mengerti</button>
    `
  );
  document.getElementById('btn-debt-guide-close')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

/** Modal panduan kontekstual saat fitur baru terbuka (tombol Lihat & Nanti). */
export function showFeatureGuideModal(host: OnboardingGuideHost, def: FeatureGuideDef): void {
  host.openModal(
    '🎉 Fitur Baru Terbuka!',
    `
      <div class="dialog-bubble" style="margin-bottom:10px;">
        <strong>${escapeHtml(def.title)}</strong>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;">${escapeHtml(def.desc)}</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button id="btn-feature-guide-close" class="btn-secondary" style="flex:1;">Nanti</button>
        <button id="btn-feature-guide-open" class="btn-primary" style="flex:1;">${escapeHtml(def.actionLabel)}</button>
      </div>
    `
  );
  document.getElementById('btn-feature-guide-close')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
  document.getElementById('btn-feature-guide-open')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    if (def.action === 'staf') host.openPhone('staf');
    else if (def.action === 'side_business') host.openSideBusinessModal();
    else host.openPhone('renovasi');
  });
}

const PROLOGUE_SKIP_ID = 'btn-skip-prologue';

/** Tampilkan tombol "Lewati Prolog" selama rangkaian dialog pembuka Hari 1 berjalan. */
export function showPrologueSkipButton(onSkip: () => void): void {
  removePrologueSkipButton();
  const btn = document.createElement('button');
  btn.id = PROLOGUE_SKIP_ID;
  btn.type = 'button';
  btn.textContent = 'Lewati Prolog ⏭';
  btn.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:470;padding:8px 14px;border-radius:999px;' +
    'border:1px solid rgba(255,255,255,0.35);background:rgba(28,25,23,0.78);color:#fefce8;' +
    'font-size:12.5px;font-weight:800;cursor:pointer;backdrop-filter:blur(4px);';
  btn.addEventListener(
    'click',
    () => {
      sfx.playClick();
      removePrologueSkipButton();
      onSkip();
    },
    { once: true }
  );
  document.body.appendChild(btn);
}

/** Hapus tombol "Lewati Prolog" (dipanggil saat prolog selesai, dilewati, atau HUD tour mulai). */
export function removePrologueSkipButton(): void {
  document.getElementById(PROLOGUE_SKIP_ID)?.remove();
}
