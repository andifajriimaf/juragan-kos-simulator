import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, BankTransaction } from '../src/types.ts';
import { businessSummary, recentNotices, rememberNotice, newApp, visitApp } from '../src/ui/phone/hubData.ts';
import { readFileSync } from 'node:fs';

test('HP: notifikasi dibatasi 50, terbaru dulu dan terpisah tiap sesi', () => {
  const st = { day: 3 } as GameState;
  for (let i = 0; i < 60; i++) rememberNotice(st, String(i), 'warn');
  assert.equal(recentNotices(st).length, 50);
  assert.equal(recentNotices(st)[0].msg, '59');
  assert.equal(recentNotices({ ...st }).length, 0);
});

test('HP: badge usaha mengikuti pembukaan fitur', () => {
  const st = {sideBusiness:'none'} as GameState;
  assert.equal(newApp(st,'usaha'), false);
  st.sideBusiness = 'laundry';
  visitApp(st,'usaha');
  assert.equal(newApp(st,'usaha'), false);
});

test('HP: arus kas tidak menghitung sewa, pinjaman atau bonus sebagai usaha', () => {
  const row = (title:string, amount:number, category:BankTransaction['category']) =>
    ({id:title, day:1, title, amount, category});
  assert.deepEqual(businessSummary([row('Sewa',400,'sewa'),row('Bonus',30,'lainnya'),
    row('Cucian',80,'usaha'),row('Beli stok deterjen',-20,'belanja'),row('Galon',50,'usaha')]), [
    {name:'Laundry', masuk:80, keluar:20}, {name:'Kios', masuk:50, keluar:0}
  ]);
});

test('HP: setiap ikon ada tepat sekali di panduan dan grid', () => {
  const src = readFileSync(new URL('../src/ui/phone/homeTab.ts', import.meta.url),'utf8');
  const ids = Array.from(src.matchAll(/\{ id: '([^']+)', color:/g), m => m[1]).sort();
  const guided = Array.from(src.matchAll(/\{ appId: '([^']+)', title:/g), m => m[1]).sort();
  const sections = Array.from(src.matchAll(/ids: \[([^\]]+)\]/g), m => m[1].split(', ').map(s => s.slice(1,-1)));
  assert.deepEqual(sections.map(s=>s.length), [4,4,4,4]);
  assert.deepEqual(sections.flat().sort(),ids);
  assert.deepEqual(guided,ids);
});
