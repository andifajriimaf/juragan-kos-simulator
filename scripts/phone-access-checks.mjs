import { createInitialState } from '../src/game/save/saveState.ts';

export function checkPhoneAccess(phone, body, check, back) {
  const st = createInitialState('normal');
  const get = selector => body.querySelector(selector);
  const tap = selector => {
    const target = get(selector);
    check(target?.offsetHeight >= 44 && target.offsetWidth >= 44 && !target.disabled, 'Target HP ' + selector);
    target.click();
  };
  const input = (selector, value) => {
    const field = get(selector);
    check(field.offsetHeight >= 44 && field.scrollWidth <= field.clientWidth + 1, 'Filter terpotong ' + selector);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  phone.open(st);
  tap('[data-find-app]');
  input('[data-app-query]', 'renov');
  check(body.querySelectorAll('[data-app-row]:not([hidden])').length === 1, 'Pencarian aplikasi');
  tap('[data-favorite-app="renovasi"]');
  input('[data-app-query]', '');
  for (const id of ['bank', 'wa', 'shop']) tap('[data-favorite-app="' + id + '"]');
  check(get('[data-favorite-app="rooms"]').disabled, 'Batas empat favorit');
  back();
  check(body.querySelectorAll('.hp-pins .phone-app-glyph + .phone-app-label').length === 4,
    'Favorit harus berupa ikon dengan nama di bawahnya');
  tap('.hp-pins [data-launch="renovasi"]');
  tap('.renov-tiles [data-renov-filter="all"]');
  input('[data-hp-filter="renov"]', 'buy');
  const cards = [...body.querySelectorAll('.renov-item:not([hidden])')];
  check(cards.length && cards.every(c => c.querySelector('.buy:enabled')), 'Filter harga dan syarat renovasi');
  input('[data-hp-filter="renov"]', 'new');
  check(!get('.renov-item.installed:not([hidden])'), 'Renovasi terpasang masih tampil');
  back();
  back();
  tap('[data-find-app]');
  for (const id of ['bank', 'wa', 'shop', 'renovasi']) tap('[data-favorite-app="' + id + '"]');
  back();
  st.rooms[0].tenant = {name:'Ayu', complaint:{id:'cat', kind:'paint', targetPaint:'sage', resolved:false}};
  phone.open(st, 'shop');
  phone.shopRoomIdx = 0;
  tap('.slim-menu summary');
  tap('[data-shop-cat="cari"]');
  input('[data-hp-filter="product"]', 'sage');
  input('[data-hp-filter="need"]', 'requested');
  check(get('[data-shop-paint="sage"]').offsetHeight >= 44, 'Cat yang diminta tidak ditemukan');
  input('[data-hp-filter="product"]', 'zzzz');
  check(!get('[data-empty-catalog]').hidden, 'Hasil kosong tanpa petunjuk');
  phone.shopCategory = 'furnitur';
  phone.open(st, 'tugas');
  for (const id of ['story','album','daily']) {
    tap('[data-task-view="' + id + '"]');
    const pane = get('.task-body');
    check(pane.scrollWidth <= pane.clientWidth + 1 && pane.scrollHeight <= 2.5 * pane.clientHeight, 'Gulir tugas ' + id);
  }
}
