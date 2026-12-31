// Periksa bingkai dan interaksi asli HP di setiap ukuran layar dan skala teks.
export function checkSlimApp(id, device, body, check) {
  const rowSelectors = {
    wa: '[data-mid]',
    rooms: '[data-room-card] > summary',
    shop: '.shop-grid-card > summary',
  };
  if (!Object.hasOwn(rowSelectors, id)) return;
  check(!device.classList.contains('phone-landscape') && device.offsetWidth <= device.offsetHeight * 0.65,
    id + ' tidak mengikuti bentuk HP beranda');
  const first = body.querySelector(rowSelectors[id]);
  const scroll = body.querySelector('.wa-list, .phone-scroll-body');
  check(first && scroll && first.offsetHeight >= 44 && scroll.scrollWidth <= scroll.clientWidth + 1,
    id + ' melebar atau baris terlalu kecil');
  const rect = first.getBoundingClientRect();
  const bounds = scroll.getBoundingClientRect();
  check(rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1, id + ' perlu gulir sebelum melihat isi');
  check(!body.querySelector('.phone-ctx-tip'), id + ' masih tertutup tips');

  const trigger = body.querySelector('.slim-tools summary');
  trigger.click();
  const menu = trigger.closest('details');
  const panel = menu.querySelector('.slim-panel');
  check(menu.open && panel.clientWidth >= body.clientWidth - 2 && panel.scrollWidth <= panel.clientWidth + 1,
    id + ' menu kategori/filter terpotong');
  panel.querySelector('[data-slim-close]').click();
  check(!menu.open, id + ' menu tidak bisa ditutup');

  if (id === 'shop') {
    const second = body.querySelectorAll(rowSelectors.shop)[1];
    const next = second.getBoundingClientRect();
    check(Math.abs(next.top - rect.top) < 1 && next.left >= rect.right, 'Toko harus dua kolom');
    check(!body.querySelector('.shop-grid-card[open]'), 'Toko membuka detail tanpa ketukan');
  }
  if (id === 'rooms') {
    first.click();
    check(first.parentElement.open && first.parentElement.querySelector('[data-room-delta]').offsetHeight > 0,
      'Detail tarif kamar tersembunyi');
    for (const button of first.parentElement.querySelectorAll('.room-adj-btn')) {
      check(button.offsetWidth >= 44 && button.offsetHeight >= 44 && button.scrollWidth <= button.clientWidth + 1,
        'Tombol tarif kamar terlalu kecil atau terpotong');
    }
    first.click();
    const manage = body.querySelector('.rooms-header summary');
    manage.click();
    check(body.querySelector('#phone-toggle-promo').offsetHeight > 0 && body.querySelector('#btn-rent-up').offsetHeight > 0,
      'Kontrol Kelola kamar hilang');
    manage.click();
  }
}
