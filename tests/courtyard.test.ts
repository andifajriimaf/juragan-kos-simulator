import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { tryCreateTenantReferralProspect } from '../src/story/socialLifeEvents.ts';
import { ensureLeftLotFishing } from '../src/game/sideZone/fishingRules.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { supplySpecial } from '../src/game/sideZone/warungSpecial.ts';
import { answerInvitation, leaveNote, offerInvitation, todayInvitation } from '../src/game/tenant/courtyard.ts';
import { kosLifeMorning } from '../src/game/tenant/kosLife.ts';
import { renderKosLife } from '../src/ui/phone/kosLifeCard.ts';

function home() {
  const st = createInitialState();
  ensureStoryProgress(st);
  st.day = 4;
  return st;
}

test('Kabar teras tidak wajib, tidak berulang, tetap sekali setelah memuat save', () => {
  const st = home();
  const host = { adjustReputation() { assert.fail(); }, adjustTenantSatisfaction() { assert.fail(); } };
  st.day = 3;
  assert.equal(offerInvitation(st), undefined);
  st.day++;
  assert.equal(offerInvitation(st, () => 0)?.id, 'gerobak');
  const next = migrateSave(JSON.stringify(st))!;
  assert.match(renderKosLife(next), /Gerobak/);
  assert.equal(answerInvitation(next, host, 3, 'gerobak', 0), undefined);
  assert.equal(answerInvitation(next, host, 4, 'kucing', 0), undefined);
  assert.equal(answerInvitation(next, host, 4, 'gerobak', -1), undefined);
  assert.ok(answerInvitation(next, host, 4, 'gerobak', 0));
  const after = migrateSave(JSON.stringify(next))!;
  assert.equal(answerInvitation(after, host, 4, 'gerobak', 0), undefined);
  assert.equal(after.leftLotGarden?.seedStock?.tomat, 2);
  after.day = 6;
  assert.equal(offerInvitation(after), undefined);
  after.day++;
  assert.equal(offerInvitation(after, () => 0)?.id, 'kucing');
  after.day++;
  assert.equal(todayInvitation(after), undefined);
  assert.equal(answerInvitation(after, host, 7, 'kucing', 1), undefined);
  assert.equal(after.story?.kosMoments?.length, 1);
});

test('Delapan pilihan situasi saat hujan, hadiah sosial hanya untuk penghuni aktif', () => {
  const st = home();
  st.weather = 'rain';
  st.rooms[0].tenant = generateProspectiveTenant(false);
  st.rooms[1].tenant = generateProspectiveTenant(false);
  const kinds = new Set<string>();
  for (let i = 0; i < 8; i++) {
    delete st.story!.courtyard;
    const item = offerInvitation(st, () => i / 8)!;
    kinds.add(item.id);
  }
  assert.equal(kinds.size, 8);
  const host = { adjustReputation() { assert.fail(); }, adjustTenantSatisfaction() { count++; } };
  let count = 0;
  assert.ok(answerInvitation(st, host, 4, 'damai', 0));
  assert.equal(count, 2);
  st.day = 12;
  st.testMode = true;
  assert.equal(offerInvitation(st), undefined);
});

test('Kabar Dimas mengikuti pilihan tempo dan surat pamit tidak menyisipkan HTML', () => {
  for (const grace of [true, false]) {
    const st = home();
    const t = st.rooms[0].tenant = { ...generateProspectiveTenant(false), storyArcId: 'dimas' as const,
      storyArcDone: true, letterDueDay: 7, dimasGrantedTime: grace, name: '<img>' };
    assert.equal(kosLifeMorning(st), undefined);
    const next = migrateSave(JSON.stringify(st))!;
    next.day = 7;
    assert.match(kosLifeMorning(next)!.text, grace ? /tiga hari/ : /jam tangan/);
    next.day++;
    assert.equal(kosLifeMorning(next), undefined);
    leaveNote(next, t, 101);
    assert.match(renderKosLife(next), /Surat perpisahan/);
    assert.doesNotMatch(renderKosLife(next), /<img>/);
  }
});

test('Alumni mengirim satu undangan dua minggu setelah reuni', () => {
  const st = home();
  st.story!.alumni = [{ name: 'Sinta', archetype: 'karyawan', reason: 'pindah_baik', day: 1,
    visit: { day: 4, kind: 'reuni', completed: true }, roomId: 101 }];
  st.day = 17;
  assert.equal(kosLifeMorning(st), undefined);
  st.day++;
  assert.match(kosLifeMorning(st)!.text, /menikah/);
  st.day += 7;
  assert.equal(kosLifeMorning(st), undefined);
});

test('Bayu mengajak satu teman tanpa menimpa calon penghuni atau mengulang bonus', () => {
  const st = home();
  st.rooms[0].tenant = { ...generateProspectiveTenant(false), name: 'Bayu', storyArcId: 'bayu',
    storyArcDone: true, satisfaction: 78 };
  st.prospectiveTenant = generateProspectiveTenant(false);
  assert.equal(tryCreateTenantReferralProspect(st, [500000], ['Bayu']).triggered, false);
  st.prospectiveTenant = null;
  assert.equal(tryCreateTenantReferralProspect(st, [500000], ['Bayu']).prospect?.referredByName, 'Bayu');
  const next = migrateSave(JSON.stringify(st))!;
  next.day += 6;
  assert.equal(tryCreateTenantReferralProspect(next, [500000], ['Bayu']).triggered, false);
});

test('Resep Mbah Darmi menambah 8.000 sekali pada penyerahan menu', () => {
  const st = home();
  st.day = 1;
  st.story!.mbahDarmiRecipeUnlocked = true;
  ensureLeftLotFishing(st).fishStock = { lele: 2 };
  ensureLeftLotGarden(st).harvestStock = { kangkung: 2 };
  const before = st.money;
  assert.equal(supplySpecial(st)?.price, 86000);
  assert.equal(supplySpecial(st), null);
  assert.equal(st.money - before, 86000);
});
