import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import type { TenantData } from '../src/types.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { sendRentReminderWaAction, type RentReminderWaHost } from '../src/ui/interactions/rentReminderWa.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't_test_kalender',
    name: 'Fitri',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Penghuni uji kalender',
    wishSummary: 'Kamar rapi',
    preferredFurniture: [],
    excuse: 'Belum gajian',
    dailyBudget: 700_000,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c27d,
    hairColor: 0x1f2937,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.2,
    lateChance: 0.1,
    rentStatus: 'paid',
    daysStayed: 3,
    missedPayments: 0,
    agreedRent: 641_000,
    matchScore: 0,
    trait: 'ramah',
    satisfaction: 80,
    lastSatisfactionDelta: 0,
    ...overrides,
  };
}

test('kalender tidak menandai tagihan yang masih sebulan lagi di tanggal hari ini', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.rooms[0].tenant = makeTenant({
    contractType: 'quarterly',
    nextBillDay: 33,
    lastScheduleReminderBillDay: -1,
  });

  const cal = renderCalendarTab(st, 3);
  assert.doesNotMatch(cal.html, /Tagihan Kamar 101 · Fitri/);
  assert.doesNotMatch(cal.html, /Jatuh tempo 30 hari lagi/);
  assert.doesNotMatch(cal.html, /class="cal-cell today[^"]*has-due/);
});

test('tombol pengingat kalender mengikuti aturan H-2 dan tidak bisa diklik saat terlalu dini', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.rooms[0].tenant = makeTenant({ nextBillDay: 13, lastScheduleReminderBillDay: -1 });

  const early = renderCalendarTab(st, 13);
  assert.match(early.html, /Tagihan Kamar 101 · Fitri/);
  assert.match(early.html, /Jatuh tempo 10 hari lagi/);
  assert.match(early.html, /data-cal-remind="0" disabled/);
  assert.match(early.html, /Pengingat H-2/);

  st.rooms[0].tenant = makeTenant({ nextBillDay: 5, lastScheduleReminderBillDay: -1 });
  const dueSoon = renderCalendarTab(st, 5);
  assert.match(dueSoon.html, /data-cal-remind="0">Ingatkan WA/);
});

test('tunggakan dari bulan lalu tetap tampil di tanggal hari ini', () => {
  const st = createInitialState('normal');
  st.day = 33;
  st.rooms[0].tenant = makeTenant({
    rentStatus: 'late',
    nextBillDay: 29,
    missedPayments: 5,
    lastScheduleReminderBillDay: -1,
  });

  const cal = renderCalendarTab(st, 3);
  assert.match(cal.html, /Nunggak 5\/15 hari/);
  assert.match(cal.html, /data-cal-remind="0">Ingatkan WA/);
});

test('kirim pengingat WA terlalu dini memberi kabar toast, bukan diam saja', () => {
  const st = createInitialState('normal');
  st.day = 3;
  st.rooms[0].tenant = makeTenant({ nextBillDay: 33, lastScheduleReminderBillDay: -1 });
  const before = st.whatsappMessages?.length ?? 0;
  const toasts: string[] = [];

  const host = {
    state: st,
    toast: (msg: string) => {
      toasts.push(msg);
    },
  } as unknown as RentReminderWaHost;

  sendRentReminderWaAction(host, 0);
  assert.equal(st.whatsappMessages?.length ?? 0, before);
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /H-2/);
});
