import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { leaveNote } from '../src/game/tenant/courtyard.ts';
import { rememberTenantLine } from '../src/game/tenant/tenantDialogueRotation.ts';
import { tenantGreeting } from '../src/ui/modals/tenant/greeting.ts';
import { somadView } from '../src/story/somad.ts';
import { MemoryPacing } from '../src/story/memoryPacing.ts';
import { collectIntroMilestones } from '../src/story/introNarrative.ts';
import { letter } from '../src/ui/legacy.ts';

function home() {
  const st = createInitialState();
  st.day = 40;
  const sp = ensureStoryProgress(st);
  const room = st.rooms[0];
  room.lampBroken = st.wifiBroken = false;
  const t = room.tenant = { ...generateProspectiveTenant(false), rentStatus: 'paid' as const,
    movedInDay: 10, daysStayed: 30, loyalty: 82, dimasGrantedTime: false };
  sp.tenantDecisionLog = [9, 39, 41].map(day => ({ day, tenantName: t.name, roomId: room.id,
    kind: day === 39 ? 'selesaikan_keluhan' : 'kasih_tempo', loyaltyDelta: 2 }));
  return { st, sp, t, room };
}

test('Surat pamit mengenali masa tinggal dan bantuan selama sewa ini saja', () => {
  const { st, sp, t, room } = home();
  leaveNote(st, t, room.id);
  assert.match(sp.farewellNotes![0].text, /30 hari.*mengeluh.*mampir/);
  t.daysStayed = 10;
  t.loyalty = 50;
  leaveNote(st, t, room.id);
  assert.doesNotMatch(sp.farewellNotes![1].text, /30 hari|mampir|menunggu/);
});

test('Tanggapan atas keputusan tidak langsung diulang atau diambil dari masa depan', () => {
  const { st, t, room } = home();
  const greet = () => tenantGreeting(st, room, t, 300000);
  const first = greet();
  assert.match(first.text, /menangani keluhan/);
  rememberTenantLine(st, first.lineKey, first.line);
  assert.notEqual(greet().text, first.text);
});

test('Somad makin menghargai pemain tanpa mengubah tujuan duel', () => {
  const { st, sp } = home();
  const initial = somadView(st)!;
  sp.somad = { projects: 0, wins: 1, nextDay: 4 };
  const respect = somadView(st)!;
  sp.somad.projects = 3;
  const friend = somadView(st)!;
  assert.equal(new Set([initial.offer.line, respect.offer.line, friend.offer.line]).size, 3);
  assert.equal(initial.offer.goal, friend.offer.goal);
  assert.equal(friend.friendly, true);
});

test('Kenangan diberi jeda, sesuai lokasi, hari dan save', () => {
  const st = createInitialState();
  const pacing = new MemoryPacing();
  pacing.add(st, ['lampu', 'halaman', 'pasar']);
  assert.match(pacing.take(st, 1, 'kos')!, /103/);
  assert.equal(pacing.take(st, 5, 'kos'), undefined);
  assert.equal(pacing.take(st, 15, 'left_lot'), undefined);
  assert.equal(pacing.take(createInitialState(), 16, 'market'), undefined);
  assert.match(pacing.take(st, 17, 'market')!, /pedagang/);
  st.day++;
  assert.equal(pacing.take(st, 40, 'kos'), undefined);
});

test('Penghuni hari kedua tidak masuk surat hari pertama atau balasan terakhir', () => {
  const { st, sp } = home();
  st.day = 2;
  st.introNarrative = { motivation: 'awal_baru', memories: ['halaman'] };
  sp.prologueSeen = true;
  collectIntroMilestones(st);
  assert.equal(st.introNarrative.firstDayNote, 'rapi');
  assert.match(letter(st), /merapikan.*gerbang/);
  assert.doesNotMatch(letter(st), /Sejak hari pertama menyambut|Bu Dewi/);
});
