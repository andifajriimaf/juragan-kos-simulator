import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { ensureStoryProgress, syncAlumni } from '../src/story/story.ts';
import { alumniLetter, availableVisit, canSayGoodbye, inviteAlumni, kosLifeMorning } from '../src/game/tenant/kosLife.ts';
import { renderKosLife } from '../src/ui/phone/kosLifeCard.ts';
import { addEvictionChoices } from '../src/ui/modals/tenant/evictionChoices.ts';
import type { TenantChoiceCtx } from '../src/ui/modals/tenant/context.ts';

function home() {
  const st = createInitialState();
  st.day = 10;
  ensureStoryProgress(st);
  for (const [i, room] of st.rooms.slice(0, 2).entries()) {
    room.tenant = { ...generateProspectiveTenant(false), id: 'p' + i, name: 'Anak ' + i,
      rentStatus: 'paid', daysStayed: 10, nextBillDay: 11, archetype: 'mahasiswa', satisfaction: 84,
      loyalty: 70, depositPaid: 100000, storyArcId: undefined };
  }
  return st;
}

test('Pamit bersifat opsional, menolak tunggakan dan melindungi transaksi aktif', () => {
  const st = home();
  assert.ok(canSayGoodbye(st, 0));
  const t = st.rooms[0].tenant!;
  t.rentStatus = 'late';
  assert.equal(canSayGoodbye(st, 0), false);
  t.rentStatus = 'paid';
  t.storyArcId = 'dimas';
  assert.equal(canSayGoodbye(st, 0), false);
  t.storyArcDone = true;
  st.ojolOrder.active = true;
  st.ojolOrder.roomIndex = 0;
  assert.equal(canSayGoodbye(st, 0), false);
  st.ojolOrder.active = false;
  st.day++;
  assert.equal(canSayGoodbye(st, 0), false);
});

test('Pamit lewat dialog, pilihan tetap tinggal, saldo kurang, pengembalian dan alumni tepat sekali', () => {
  const st = home();
  const room = st.rooms[0];
  const t = room.tenant!;
  let confirm: any;
  const choices: any[] = [];
  const payments: number[] = [];
  const host = { currentState: () => st, toast() {}, closeRpgDialogue() {}, portraitForTenant() {}, portraitImageForTenant() {},
    openRpgDialogue: (cfg: any) => confirm = cfg, syncAndSave: () => syncAlumni(st),
    logBankTx: (_label: string, amount: number) => payments.push(amount) };
  addEvictionChoices({ st, room, t, choices, host, roomIndex: 0, rent: 200000 } as unknown as TenantChoiceCtx);
  choices.find(c => c.label.startsWith('Pamit')).onSelect();
  confirm.choices[0].onSelect();
  assert.equal(room.tenant, t);
  st.money = 0;
  confirm.choices[1].onSelect();
  assert.equal(room.tenant, t);
  st.money = 300000;
  confirm.choices[1].onSelect();
  confirm.choices[1].onSelect();
  assert.equal(room.tenant, null);
  assert.deepEqual(payments, [-100000]);
  assert.equal(st.money, 200000);
  assert.equal(st.story!.alumni?.length, 1);
  assert.equal(availableVisit(st), undefined);
  st.day += 3;
  assert.equal(availableVisit(st)?.person.name, t.name);
});

test('Persahabatan tumbuh pada hari ketiga dan ketujuh, pergantian tetangga memulai ulang', () => {
  const st = home();
  assert.equal(kosLifeMorning(st), undefined);
  st.day += 2;
  assert.equal(kosLifeMorning(st)?.satisfaction, 2);
  assert.equal(kosLifeMorning(st), undefined);
  const next = migrateSave(JSON.stringify(st))!;
  next.day += 4;
  assert.equal(kosLifeMorning(next)?.satisfaction, 4);
  next.rooms[1].tenant!.id = 'baru';
  next.day += 4;
  assert.equal(kosLifeMorning(next), undefined);
  assert.equal(next.story!.kosFriends?.[0].stage, 0);
});

test('Undangan sekali, ingat kebaikan, aman dimuat ulang dan tanpa markup nama', () => {
  const st = home();
  const sp = st.story!;
  sp.alumni = [{ name: '<img>', day: 4, roomId: 103, reason: 'pindah_baik', relationship: 80, archetype: 'kreator' }];
  sp.tenantDecisionLog = [{ tenantName: '<img>', roomId: 103, kind: 'kasih_tempo', day: 2, loyaltyDelta: 4 }];
  assert.match(alumniLetter(st, sp.alumni[0]), /waktu buat bayar/);
  assert.doesNotMatch(renderKosLife(st), /<img>/);
  assert.equal(inviteAlumni(st, 1, 'reuni'), false);
  assert.equal(inviteAlumni(st, 0, 'reuni'), true);
  assert.equal(inviteAlumni(st, 0, 'berbagi'), false);
  assert.equal(kosLifeMorning(st), undefined);
  const next = migrateSave(JSON.stringify(st))!;
  next.day++;
  const visit = kosLifeMorning(next)!;
  assert.equal(visit.satisfaction, 5);
  assert.equal(visit.residents.length, 2);
  assert.equal(kosLifeMorning(next), undefined);
  assert.doesNotMatch(renderKosLife(next), /<img>/);
  assert.equal(next.story!.kosMoments?.length, 1);
});

test('Kunjungan RT, jeda lima hari, alumni tanpa riwayat baik dan mode tes', () => {
  const st = home();
  const entry = { name: 'Ayu', day: 3, roomId: 103, archetype: 'desainer', relationship: 70 };
  st.story!.alumni = [entry];
  assert.equal(availableVisit(st), undefined);
  st.story!.alumni.push({ ...entry, reason: 'pindah_baik' }, { ...entry, name:'Budi', reason:'pindah_baik' });
  assert.ok(inviteAlumni(st, 2, 'berbagi'));
  st.day++;
  assert.equal(kosLifeMorning(st)?.rating, 0.08);
  assert.equal(availableVisit(st), undefined);
  st.day += 5;
  assert.equal(availableVisit(st)?.index, 1);
  st.testMode = true;
  assert.equal(inviteAlumni(st, 1, 'reuni'), false);
  assert.equal(kosLifeMorning(st), undefined);
});
