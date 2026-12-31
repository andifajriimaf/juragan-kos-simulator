import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, BankTransaction } from '../src/types.ts';
import { businessSummary, newApp, visitApp } from '../src/ui/phone/hubData.ts';
import { renderBusiness } from '../src/ui/phone/hubViews.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { PHONE_GUIDE_STEPS, renderHomeTab } from '../src/ui/phone/homeTab.ts';

test('HP: notifikasi mengikuti pusat notifikasi HUD dan teks aman', async () => {
  const { renderNotices } = await import('../src/ui/phone/hubViews.ts');
  const html = renderNotices([{level:'info',message:'<b>Penghuni</b>'}]);
  assert.match(html,/&lt;b&gt;Penghuni/);
  assert.match(renderNotices([]),/Belum ada kabar/);
});

test('HP: badge usaha mengikuti pembukaan fitur', () => {
  const st = {sideBusiness:'none'} as GameState;
  assert.equal(newApp(st,'usaha'), false);
  st.sideBusiness = 'laundry';
  visitApp(st,'usaha');
  assert.equal(newApp(st,'usaha'), false);
});

test('HP: Usaha Saya belum menampilkan tombol beli stok sebelum usaha Laundry dibuka', () => {
  const st = createInitialState();
  const closed = renderBusiness(st);
  assert.doesNotMatch(closed, /phone-buy-supplies/);
  assert.match(closed, /Lihat renovasi Laundry/);
  st.sideBusiness = 'laundry';
  const open = renderBusiness(st);
  assert.match(open, /phone-buy-supplies/);
  assert.match(open, /Beli stok \+/);
});

test('HP: arus kas tidak menghitung sewa, pinjaman atau bonus sebagai usaha', () => {
  const row = (title:string, amount:number, category:BankTransaction['category']) =>
    ({id:title, day:1, title, amount, category});
  assert.deepEqual(businessSummary([row('Sewa',400,'sewa'),row('Bonus',30,'lainnya'),
    row('Cucian',80,'usaha'),row('Beli stok deterjen',-20,'belanja'),row('Galon',50,'usaha')]), [
    {name:'Laundry', masuk:80, keluar:20}, {name:'Kios', masuk:50, keluar:0}
  ]);
});

test('HP: panduan menyorot setiap ikon sekali sesuai urutan baris beranda', () => {
  const state = createInitialState();
  const view = { phoneTheme: 'daylight', showPhoneGuide: false } as const;
  const home = renderHomeTab(state, view);
  const ids = Array.from(home.matchAll(/class="phone-app-icon" data-app="([^"]+)"/g), m => m[1]);
  assert.deepEqual(ids.slice(0, 4), ['wa', 'billing', 'rooms', 'tugas']);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(PHONE_GUIDE_STEPS.map(step => step.appId), ids);
  for (const [phoneGuideStep, id] of ids.entries()) {
    const html = renderHomeTab(state, { ...view, showPhoneGuide: true, phoneGuideStep });
    const spots = Array.from(html.matchAll(/tour-spotlight" data-app="([^"]+)"/g), m => m[1]);
    assert.deepEqual(spots, [id]);
    assert.ok(html.includes(`Panduan HP (${phoneGuideStep + 1}/${ids.length})`));
    assert.equal(html.includes('Mulai Pakai HP!'), phoneGuideStep === ids.length - 1);
  }
});
