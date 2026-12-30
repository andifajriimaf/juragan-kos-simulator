import { createInitialState } from '../src/game/save/saveState.ts';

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
}
