import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntilWeedRegrow,
  growBackWeeds,
  markWeedPulled,
  scheduleWeedRegrow,
  WEED_REGROW_CHANCE,
  WEED_REGROW_MAX_DAYS,
  WEED_REGROW_MIN_DAYS,
  type WeedRegrowState,
} from '../src/game/core/weedRegrow.ts';
import { createSeededRandom } from '../src/game/core/rng.ts';

const stateOf = (day: number, pulled: string[] = []): WeedRegrowState => ({
  day,
  pulledWeedIds: pulled,
  weedRegrowAt: {},
});

test('rumput liar tumbuh lagi beberapa hari kemudian, tidak setiap hari', () => {
  const always = () => 0.1;
  const at = scheduleWeedRegrow(12, always);
  assert.equal(at, 12 + WEED_REGROW_MIN_DAYS);
  assert.ok(WEED_REGROW_MIN_DAYS >= 3, 'jangan tumbuh lagi dalam sehari-dua hari');
  assert.ok(WEED_REGROW_MAX_DAYS <= 14, 'tetap wajar, bukan puluhan hari');

  const latest = scheduleWeedRegrow(12, () => 0.2) ?? 0;
  assert.ok(latest <= 12 + WEED_REGROW_MAX_DAYS);

  // Sebagian rumpun tidak tumbuh lagi sama sekali supaya halaman makin rapi.
  assert.equal(scheduleWeedRegrow(12, () => 0.99), null);
  assert.ok(WEED_REGROW_CHANCE > 0 && WEED_REGROW_CHANCE < 1);

  // Sebaran hari: ada yang 4 hari, ada yang lebih lama (bukan angka tetap).
  const rng = createSeededRandom(2026);
  const days = new Set<number>();
  let regrownCount = 0;
  for (let i = 0; i < 200; i++) {
    const day = scheduleWeedRegrow(1, rng);
    if (day !== null) {
      regrownCount++;
      days.add(day);
      assert.ok(day >= 1 + WEED_REGROW_MIN_DAYS && day <= 1 + WEED_REGROW_MAX_DAYS);
    }
  }
  assert.ok(days.size >= 3, 'jeda tumbuh bervariasi, bukan satu angka');
  assert.ok(regrownCount > 60 && regrownCount < 190, 'sebagian besar tumbuh lagi, sebagian tidak');
});

test('mencabut rumput mencatat hari tumbuh, dan baru muncul setelah harinya lewat', () => {
  const st = stateOf(5, []);
  markWeedPulled(st, 'weed_3', () => 0.1);
  assert.deepEqual(st.pulledWeedIds, ['weed_3']);
  assert.equal(st.weedRegrowAt?.weed_3, 5 + WEED_REGROW_MIN_DAYS);
  assert.equal(daysUntilWeedRegrow(st, 'weed_3'), WEED_REGROW_MIN_DAYS);
  assert.equal(daysUntilWeedRegrow(st, 'weed_9'), null);

  // Hari belum tiba: rumput tetap hilang.
  st.day = 5 + WEED_REGROW_MIN_DAYS - 1;
  assert.deepEqual(growBackWeeds(st), []);
  assert.deepEqual(st.pulledWeedIds, ['weed_3']);

  // Hari tumbuh tiba: rumpun kembali & jadwalnya dibersihkan.
  st.day = 5 + WEED_REGROW_MIN_DAYS;
  assert.deepEqual(growBackWeeds(st), ['weed_3']);
  assert.deepEqual(st.pulledWeedIds, []);
  assert.equal(st.weedRegrowAt?.weed_3, undefined);
  // Aman dipanggil lagi di hari yang sama.
  assert.deepEqual(growBackWeeds(st), []);

  // Rumpun yang tidak dijadwalkan tetap bersih selamanya.
  const st2 = stateOf(3, ['weed_7']);
  markWeedPulled(st2, 'weed_8', () => 0.99);
  assert.equal(st2.weedRegrowAt?.weed_8, undefined);
  for (let d = 4; d < 40; d++) {
    st2.day = d;
    assert.deepEqual(growBackWeeds(st2), []);
  }
  assert.deepEqual(st2.pulledWeedIds, ['weed_7', 'weed_8']);
});

test('banyak rumpun yang dicabut tumbuh lagi bertahap, bukan serentak', () => {
  const st = stateOf(10, []);
  const rng = createSeededRandom(77);
  for (let i = 0; i < 16; i++) markWeedPulled(st, `weed_${i}`, rng);
  const scheduled = Object.keys(st.weedRegrowAt ?? {});
  assert.ok(scheduled.length > 0);
  let total = 0;
  const perDay: number[] = [];
  for (let day = 11; day <= 30; day++) {
    st.day = day;
    const grown = growBackWeeds(st);
    perDay.push(grown.length);
    total += grown.length;
  }
  assert.equal(total, scheduled.length, 'semua yang dijadwalkan tumbuh lagi');
  assert.ok(perDay.filter((n) => n > 0).length >= 2, 'tumbuhnya tersebar di beberapa hari');
  assert.equal(st.pulledWeedIds?.length, 16 - scheduled.length);
});
