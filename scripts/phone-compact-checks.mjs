import { createInitialState } from '../src/game/save/saveState.ts';

// Navigasi yang mudah terlewat ketika hanya membuka lalu menutup setiap aplikasi.
export function checkCompactApps(phone, body, check, checkSlim, back) {
  const st = createInitialState('normal');
  const tap = selector => {
    const target = body.querySelector(selector);
    check(target?.offsetHeight >= 44 && !target.disabled, 'Target ketuk kecil atau tidak aktif ' + selector);
    target.click();
    checkSlim();
    const view = body.querySelector('.agenda-sheet[open] .agenda-panel, .compact');
    if (view) check(view.scrollWidth <= view.clientWidth + 1, 'Isi terpotong setelah mengetuk ' + selector);
  };

  phone.open(st, 'renovasi');
  const initial = body.querySelector('.remodel');
  check(initial.scrollHeight <= initial.clientHeight + 1, 'Kategori Renovasi masih perlu digulir');
  for (const key of ['fasad', 'tema', 'taman', 'ekspansi', 'fasilitas', 'all']) {
    tap('.renov-tiles [data-renov-filter="' + key + '"]');
    check(body.querySelector('.renov-item') && phone.renovasiFilter === key, 'Kategori kosong ' + key);
    back();
    check(body.querySelector('.renov-tiles'), 'Back harus membuka kategori Renovasi');
  }
  phone.open(st, 'shop');
  tap('.slim-menu summary');
  tap('[data-shop-cat="dekorasi"]');
  check(body.querySelector('.shop-grid-card') && !body.querySelector('.paint-option'), 'Dekorasi tercampur cat');
  tap('.slim-menu summary');
  tap('[data-shop-cat="dekor_cat"]');
  tap('.paint-option summary');
  check(body.querySelector('.paint-option[open] [data-shop-paint]')?.offsetHeight >= 44, 'Rincian cat hilang');
  phone.open(st, 'usaha');
  const kiosk = body.querySelector('.kiosk');
  check(kiosk.innerText.includes(st.tokenQuota + ' transaksi') && !kiosk.innerText.includes('Rp'),
    'Kuota token harus ditampilkan sebagai jumlah transaksi');
  tap('[data-laundry-renov]');
  check(body.querySelector('details[open] #phone-shop-side-biz'), 'Syarat Laundry tidak terbuka');
  tap('[data-agenda] summary');
  tap('[data-renov-filter="tema"]');
  tap('.renov-item summary');
  check(body.querySelector('details[open] [data-theme-preview]')?.offsetWidth > 0, 'Pratinjau tema hilang');
  check(body.querySelector('details[open] [data-kos-theme]')?.disabled, 'Tema aktif dapat dibeli ulang');
  phone.open(st, 'tema_kos');
  checkSlim();
  tap('.renov-item summary');
  st.upgrades.lahan_baru = true;
  st.sideBusiness = 'laundry';
  st.laundryStaffHired = true;
  st.timeOfDay = 10;
  st.laundry.customers.push({ id: '1', name: 'Sari', status: 'waiting_pickup', serviceTier: 'kilat', deadlineSeconds: 16, clothesCount: 2 });
  Object.assign(st.laundry.machines[0], { status: 'drying', progress: 0.5, customerName: 'Sari', customerId: '1' });
  phone.open(st, 'usaha');
  check(body.querySelector('#phone-buy-supplies')?.offsetHeight >= 44, 'Beli stok tidak tersedia');
  tap('.agenda-body summary');
  const sheet = () => body.querySelector('.agenda-sheet[open] .agenda-panel');
  check(sheet().innerText.includes('50%') && sheet().innerText.includes('dtk') &&
    sheet().querySelector('#phone-shop-side-biz')?.offsetHeight >= 44, 'Detail Laundry terpotong');
  back();
  tap('.agenda-body .agenda-sheet:nth-of-type(2) summary');
  check(sheet().innerText.includes('Sari') && sheet().innerText.includes('16 dtk'), 'Antrean Kilat hilang');
  back();
  tap('.agenda-body .agenda-sheet:nth-of-type(3) summary');
  check(sheet().innerText.includes('Total biaya') && sheet().innerText.includes('terlambat'), 'Rincian Laundry hilang');
  back();
  check(phone.activeTab === 'usaha', 'Back rincian mesin keluar dari Usaha');

  phone.open(st, 'rival');
  tap('[data-rival-tab="cerita"]');
  tap('.mini-fold summary');
  tap('[data-rival-tab="prestasi"]');
  tap('[data-ach-tab="claimed"]');
  tap('[data-ach-tab="all"]');
  check(body.querySelector('.achievement'), 'Prestasi tidak tampil');
  phone.open(st, 'panduan');
  tap('[data-app="notices"]');
  tap('.agenda-body summary');
  back();
  check(phone.activeTab === 'notices', 'Back keluhan keluar dari Notifikasi');
  phone.open(st, 'cuaca');
  check(body.querySelectorAll('.weather-hour-card').length === 6, 'Prakiraan kurang dari enam jam');
  tap('[data-weather-back]');
  check(phone.activeTab === 'home', 'Cuaca tidak kembali ke beranda');

  phone.open(st, 'peta');
  for (const id of ['pasar', 'gerbang', 'lahan_kiri', 'rumah_juragan']) {
    const selector = 'dialog.village[open] [data-map-place="' + id + '"]';
    const rect = body.querySelector(selector).getBoundingClientRect();
    check(rect.width >= 44 && rect.left >= 0 && rect.right <= innerWidth &&
      rect.top >= 0 && rect.bottom <= innerHeight, 'Tujuan terpotong: ' + id);
    tap(selector);
    const action = id === 'rumah_juragan' ? '[data-map-owner-room]' : '[data-fast-travel="' + id + '"]';
    check(body.querySelector('dialog[open] .map-tooltip-go' + action)?.offsetHeight >= 44, 'Tujuan salah: ' + id);
    tap('[data-map-pin-close]');
    check(!body.querySelector('.map-tooltip'), 'Info belum tertutup: ' + id);
  }
  tap('[data-map-dismiss]');
  check(!body.querySelector('dialog[open]'), 'Peta masih menutupi daftar lokasi');
  const targets = body.querySelectorAll('[data-map-pin], [data-map-room]');
  check(targets.length === 7 + st.rooms.length && [...targets].every(el => el.offsetWidth >= 44 && el.offsetHeight >= 44),
    'Pin atau nomor kamar hilang atau terlalu kecil');
  check(body.querySelector('[data-map-pin="laundry"]')?.disabled === false, 'Laundry aktif tetap terkunci');
  tap('[data-map-pin="rumah_juragan"]');
  check(body.querySelector('[data-map-owner-room]')?.offsetHeight >= 44, 'Akses rumah tidak tampil');
  back();
  check(phone.activeTab === 'peta' && !body.querySelector('.map-tooltip'), 'Back info lokasi keluar dari peta');
  tap('[data-map-pin="kompleks"]');
  tap('[data-map-open-rooms]');
  check(phone.activeTab === 'rooms', 'Kompleks tidak membuka Kamar Kos');
}
