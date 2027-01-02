import { createInitialState } from '../src/game/save/saveState.ts';
import { startInvestmentGoal } from '../src/game/economy/lateGameInvestment.ts';

export function checkPhoneOperations(phone, body, check, checkSlim, back, recipients) {
  const st = createInitialState('normal');
  st.day = 8;
  st.rooms[0].tenant = { name: 'Sari', agreedRent: 350000, rentStatus: 'late', partialRentPaid: 100000 };
  st.rooms[1].block = 'B';
  st.rooms[1].tenant = { name: 'Bayu', agreedRent: 320000, rentStatus: 'due' };
  const tap = selector => {
    const el = body.querySelector(selector);
    check(el?.offsetHeight >= 44 && !el.disabled, 'Target ketuk tidak tersedia atau terlalu kecil ' + selector);
    el.click();
  };
  phone.open(st);
  const quick = '[data-phone-section="quick-actions"]';
  const grid = body.querySelector('.phone-app-grid');
  check(!body.querySelector('.phone-hero-bal').offsetHeight && !body.querySelector(quick).offsetHeight,
    'Ringkasan atau aksi tampil di antara ikon');
  tap('[data-overview]');
  check(body.querySelector('.phone-hero-bal').offsetHeight && !grid.offsetHeight, 'Ringkasan gagal terbuka');
  const balance = body.querySelector('.phone-hero-bal').textContent;
  check(!body.querySelector(quick).open, 'Aksi cepat harus terlipat saat pertama dibuka');
  tap(quick + ' summary');
  st.money += 1000;
  phone.refresh(st);
  check(body.querySelector('.phone-hero-bal').textContent !== balance, 'Saldo HP tidak diperbarui');
  check(body.querySelector('.phone-app-grid') === grid, 'Grid dibuat ulang ketika saldo berubah');
  check(body.querySelector(quick).open, 'Aksi cepat tertutup saat refresh');
  tap(quick + ' summary');
  back();
  check(grid.offsetHeight, "Kembali dari ringkasan gagal");
  st.money -= 1000;
  st.rooms[0].tenant.complaint = { kind: 'mati_lampu', message: 'Lampu mati', resolved: false };
  tap('.phone-app-icon[data-app="panduan"]');
  tap('[data-app="notices"]');
  tap('.agenda-body summary');
  tap('.hp-complaint');
  check(phone.activeTab === 'rooms' && phone.roomsFocusRoomId === st.rooms[0].id && body.querySelector('#room-card-' + st.rooms[0].id), 'Keluhan salah kamar');
  back();
  check(phone.activeTab === 'notices' && body.querySelector('.agenda-sheet[open] .hp-complaint'), 'Back kehilangan daftar keluhan');
  back();
  back();
  check(phone.activeTab === 'panduan', 'Back kehilangan asal Panduan');
  const reduced = document.body.classList.contains('reduce-motion');
  document.body.classList.add('reduce-motion');
  try {
    body.querySelector('[data-app="cuaca"]').closest('details').querySelector('summary').click();
    tap('[data-app="cuaca"]');
    check(!body.getAnimations().some(a => a.playState === 'running'), 'Transisi tetap aktif saat gerakan dikurangi');
    tap('[data-weather-back]');
  } finally {
    document.body.classList.toggle('reduce-motion', reduced);
  }
  check(phone.activeTab === 'panduan', 'Back Cuaca kehilangan Panduan');
  back();
  check(phone.activeTab === 'home' && !body.querySelector(quick).open, 'Beranda kehilangan pilihan ringkas');
  delete st.rooms[0].tenant.complaint;

  const checkPanel = () => {
    checkSlim();
    const panel = body.querySelector('.agenda-sheet[open] .agenda-panel');
    check(panel && panel.scrollWidth <= panel.clientWidth + 1, 'Panel melebar di ' + phone.activeTab);
  };

  phone.open(st, 'billing');
  tap('[data-agenda] summary');
  checkPanel();
  tap('[data-bill-block="B"]');
  tap('.rent-row');
  checkPanel();
  check(body.querySelector('.agenda-sheet[open] [data-remind="1"]'), 'Salah kamar di Blok B');
  back();
  tap('summary .ops-action');
  checkPanel();
  check(!recipients.length && !body.innerText.includes('Sari'), 'Konfirmasi pengingat salah blok');
  tap('#btn-bill-remind-all');
  check(recipients.join(',') === '1', 'Pengingat terkirim di luar blok terpilih');

  st.bankHistory = [{ id: 't', day: 1, title: 'Sewa uji', category: 'sewa', amount: 350000 }];
  phone.open(st, 'laporan');
  checkSlim();
  tap('[data-report-week="-1"]');
  check(body.querySelectorAll('.week-bars').length === 7, 'Grafik minggu penuh tidak lengkap');
  tap('[data-report-day="1"]');
  check(body.querySelector('.week-detail')?.innerText.includes('Sewa uji'), 'Transaksi harian hilang');
  tap('[data-report-week="1"]');
  check(!body.querySelector('.week-detail'), 'Pilihan hari terbawa ke minggu berikutnya');

  st.staffHired = true;
  phone.open(st, 'staf');
  tap('.operations .agenda-sheet summary');
  checkPanel();
  for (const section of body.querySelectorAll('.staff-options')) {
    section.querySelector('summary').click();
    checkPanel();
  }
  check(body.querySelector('[data-staff-salary="ujang"]')?.offsetHeight >= 44, 'Tawaran gaji tidak muncul');
  check(body.querySelector('[data-staff-automation="ujangAutoMaintain"]')?.offsetHeight >= 44, 'Otomasi tidak muncul');
  back();
  check(phone.activeTab === 'staf' && !body.querySelector('.agenda-sheet[open]'), 'Back detail staf gagal');

  phone.open(st, 'tugas');
  tap('[data-task-view="album"]');
  tap('[data-phone-section="guidance"] > summary');
  const checkRows = selector => {
    const rows = [...body.querySelectorAll(selector)];
    check(rows.length && rows.every(row => row.firstElementChild.offsetWidth >= 90 &&
      row.scrollWidth <= row.clientWidth + 1), 'Kolom deskripsi terjepit ' + selector);
  };
  checkRows('.gp-goal-row');

  st.money = 12_345_678;
  phone.open(st, 'bank');
  tap('[data-phone-section="invest"] > summary');
  check(body.querySelector('[data-invest-goal]')?.offsetHeight >= 44, 'Pilih Target terlalu kecil');
  check(startInvestmentGoal(st, 'reksa_kos').ok, 'Investasi uji gagal dimulai');
  phone.render();
  body.querySelector('[data-phone-section="invest"]').open = true;
  const deposits = [...body.querySelectorAll('[data-invest-deposit]')];
  check(deposits.length && deposits.every(button => {
    const range = document.createRange();
    range.selectNodeContents(button);
    return button.offsetHeight >= 44 && range.getClientRects().length === 1 &&
      button.scrollWidth <= button.clientWidth + 1;
  }), 'Nominal setoran terpecah atau terpotong');
  tap('[data-bank-tab="keuangan"]');
  const finance = body.querySelector('.phone-scroll-body');
  check(finance.scrollHeight <= 4 * finance.clientHeight, 'Keuangan terlalu panjang sebelum rincian dibuka');
  for (const id of ['forecast', 'payback']) {
    const section = '[data-phone-section="' + id + '"]';
    tap(section + ' > summary');
    const entries = body.querySelectorAll(section + ' .fin-entry');
    for (const entry of entries) {
      const summary = entry.querySelector('summary');
      check(summary.offsetHeight >= 44, 'Ringkasan arus kas atau investasi terlalu kecil');
      summary.click();
      checkRows(section + ' .fin-entry[open] .fin-detail-row');
      summary.click();
    }
    tap(section + ' > summary');
  }
  st.risk = { ...st.risk, loanBalance: 3_000_000, loanSource: 'bank', unpaidStaffSalary: 250_000 };
  phone.open(st, 'bank');
  tap('[data-bank-tab="pinjaman"]');
  tap('#phone-toggle-installment');
  const chips = body.querySelectorAll('[data-cicil]');
  check(chips.length === 3 && [...body.querySelectorAll('.bank-section-card :is(button,input)')]
    .every(el => el.offsetHeight >= 44 && el.offsetWidth >= 44), 'Kontrol pinjaman terlalu kecil');
  tap('[data-cicil]');
  check(body.querySelector('#phone-installment-input').value === chips[0].dataset.cicil, 'Nominal cicilan tidak sesuai');

  for (const [tab, key, filter, label] of [
    ['wa', 'wa', 'urgent', 'Keluhan/Tagihan'],
    ['rooms', 'room', 'due', 'Jatuh Tempo'],
  ]) {
    phone.open(st, tab);
    tap('.slim-tools summary');
    tap(`[data-${key}-filter="${filter}"]`);
    const input = body.querySelector('.slim-tools input');
    input.value = 'Sari';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const active = body.querySelector('.phone-header-copy .wa-chat-sub');
    check(active?.innerText === label && active.scrollWidth <= active.clientWidth + 1,
      'Filter aktif hilang atau terpotong saat mencari di ' + tab);
    tap('.slim-tools summary');
    tap(`[data-${key}-filter="all"]`);
  }
}
