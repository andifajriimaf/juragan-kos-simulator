import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInitialState } from '../src/game/save/saveState.ts';
import { buildRentContractOptions, sariAdvance } from '../src/game/economy/rentContracts.ts';
import { formatRp } from '../src/data/data.ts';
import { CHARACTER_ARCS } from '../src/story/arcs.ts';
import { tenantGreeting } from '../src/ui/modals/tenant/greeting.ts';
import type { TenantData } from '../src/types.ts';

test('FINAL-10: teaser, dialog dan pilihan Sari sesuai durasi pembayaran', () => {
  const st = createInitialState('normal');
  const step = CHARACTER_ARCS.sari.steps[2];
  const duration = sariAdvance(500000).days + ' hari';
  for (const text of [step.title, step.waTeaser, step.dialogIntro(101, st), step.optionA.label]) {
    assert.ok(text.toLowerCase().includes(duration));
    assert.doesNotMatch(text, /180 hari/i);
  }
});

test('FINAL-15: dialog penghuni menyebut periode kontrak dan sisa sewa setelah cicilan', () => {
  const st = createInitialState('normal');
  const room = st.rooms[0];
  for (const c of buildRentContractOptions(500000, 1)) {
    const tenant = { name: 'Rina', contractType: c.type, rentStatus: 'due', partialRentPaid: 100000,
      activity: 'in_room', satisfaction: 75, missedPayments: 0, movedInDay: 1 } as TenantData;
    room.tenant = tenant;
    const { text, metaHtml } = tenantGreeting(st, room, tenant, c.cycleRent);
    assert.ok(text.includes(c.cycleDays + ' hari'));
    assert.ok(text.includes(formatRp(c.cycleRent - 100000)));
    assert.ok(metaHtml.includes(formatRp(c.cycleRent - 100000)));
  }
});
