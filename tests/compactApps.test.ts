import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { PHONE_GUIDE_STEPS } from '../src/ui/phone/homeTab.ts';
import { renderGuide, renderNotices } from '../src/ui/phone/hubViews.ts';
import { renderRivalTab } from '../src/ui/phone/rivalTab.ts';
import { renderRenovasiApp, renderKosThemeApp, type RenovasiFilter } from '../src/ui/phone/shopTab.ts';
import { KOS_THEME_CATALOG } from '../src/data/data.ts';

test('Panduan membuka semua tujuan HP lain satu kali tanpa mengarahkan ke dirinya sendiri', () => {
  const ids = Array.from(renderGuide().matchAll(/data-app="([^"]+)"/g), match => match[1]);
  assert.deepEqual(ids, [...PHONE_GUIDE_STEPS.map(step => step.appId).filter(id => id !== 'panduan'), 'notices']);
  assert.deepEqual(ids.sort(), 'wa calendar billing rooms tugas peta bank laporan cuaca shop renovasi staf rival usaha notices'.split(' ').sort());
});

test('Renovasi mempertahankan harga, batasan tema, dan cakupan tiap kategori', () => {
  const st = createInitialState();
  const render = (renovasiFilter: RenovasiFilter) => renderRenovasiApp(st, {
    shopCategory: 'furnitur', shopRoomIdx: 0, renovasiFilter, showShopGuide: false,
  });
  const all = render('all');
  assert.match(all, /data-shop-upg="lantai_2"/);
  assert.match(all, /data-renov-filter="tema"/);
  const themes = render('tema');
  assert.doesNotMatch(themes, /data-shop-upg=/);
  for (const html of [themes, renderKosThemeApp(st), all]) {
    assert.equal(html.match(/data-theme-preview=/g)?.length, KOS_THEME_CATALOG.length);
    assert.equal(html.match(/data-kos-theme="[^"]+"[^>]* disabled/g)?.length, KOS_THEME_CATALOG.length);
  }
  assert.match(render('ekspansi'), /id="phone-shop-side-biz"/);
  assert.doesNotMatch(render('fasilitas'), /data-kos-theme=|id="phone-shop-side-biz"/);
});

test('Ulasan Rival menampilkan teks dari simpanan sebagai teks biasa', () => {
  const st = createInitialState();
  st.cariKosReviews = [{ id: 'r', author: '<nama>', tag: '<tag>', text: '<ulasan>', day: 1, stars: 5 }];
  const html = renderRivalTab(st, { rivalTab: 'rival', rivalAchTab: 'active' });
  assert.match(html, /&lt;nama&gt;[\s\S]*&lt;tag&gt;[\s\S]*&lt;ulasan&gt;/);
  assert.doesNotMatch(html, /<nama>|<tag>|<ulasan>/);
});

test('Notifikasi menampilkan petunjuk kosong untuk keluhan dan transaksi', () => {
  const html = renderNotices([], { rooms: [], bankHistory: [] });
  assert.match(html, /Belum ada keluhan/);
  assert.match(html, /Belum ada transaksi/);
  assert.doesNotMatch(html, /data-map-room/);
});
