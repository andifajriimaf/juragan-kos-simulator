import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { closeSomadDay, somadView, startSomad } from '../src/story/somad.ts';
import { somadCard } from '../src/ui/phone/somadCard.ts';

function home(day = 4) {
  const st = createInitialState();
  st.day = day;
  ensureStoryProgress(st);
  st.rooms[0].tenant = { ...generateProspectiveTenant(false), satisfaction: 78 };
  return st;
}

test('Ajakan mulai hari 4 dan berhenti saat Melati dibeli atau di sandbox', () => {
  const st = home(3);
  assert.equal(somadCard(st), '');
  st.day++;
  st.testMode = true;
  assert.equal(startSomad(st, 'team'), false);
  st.testMode = false;
  assert.ok(startSomad(st, 'duel'));
  st.story!.kosMelatiBought = true;
  assert.equal(somadCard(st), '');
  assert.equal(closeSomadDay(st), undefined);
});

test('Dua malam cukup, tema terkunci, klik ganda dan reload tidak menggandakan hadiah', () => {
  const st = home(8);
  st.trashSpots.forEach(t => t.active = false);
  assert.ok(startSomad(st, 'duel'));
  assert.equal(startSomad(st, 'team'), false);
  closeSomadDay(st);
  closeSomadDay(st);
  const loaded = migrateSave(JSON.stringify(st))!;
  loaded.day++;
  assert.equal(somadView(loaded)?.theme, 0);
  assert.equal(somadView(loaded)?.record.active?.points, 1);
  assert.equal(closeSomadDay(loaded)?.rating, 0.05);
  assert.equal(closeSomadDay(loaded), undefined);
  assert.equal(startSomad(loaded, 'duel'), false);
  loaded.day += 3;
  assert.equal(somadView(loaded)?.theme, 1);
  assert.ok(startSomad(loaded, 'duel'));
});

test('Kos kosong tidak bisa menang dan gagal tanpa denda', () => {
  const st = home(14);
  st.rooms[0].tenant = null;
  const cash = st.money;
  startSomad(st, 'duel');
  closeSomadDay(st);
  st.day++;
  closeSomadDay(st);
  st.day++;
  const result = closeSomadDay(st)!;
  assert.equal(result.rating, 0);
  assert.equal(result.happiness, 0);
  assert.equal(st.money, cash);
  assert.equal(somadView(st)?.record.wins, 0);
});

test('WiFi dan lampu harus berfungsi, kepuasan dihitung dari kamar terisi', () => {
  const st = home(9);
  st.rooms.forEach(r => r.lampBroken = false);
  st.wifiBroken = true;
  assert.equal(somadView(st)?.ready, false);
  st.wifiBroken = false;
  assert.equal(somadView(st)?.ready, true);
  st.rooms[2].lampBroken = true;
  assert.equal(somadView(st)?.ready, false);
  st.day = 14;
  assert.equal(somadView(st)?.ready, true);
  st.rooms[0].tenant!.satisfaction = 74;
  assert.equal(somadView(st)?.ready, false);
});

test('Kerja sama menghitung aksi baru dan membuka cerita tanpa memaksa ending rival', () => {
  const st = home();
  const sp = st.story!;
  sp.passersbyGreetedCount = 20;
  for (let round = 1; round <= 3; round++) {
    assert.ok(startSomad(st, 'team'));
    assert.equal(somadView(st)?.progress, 0);
    sp.passersbyGreetedCount += 4;
    const result = closeSomadDay(st)!;
    assert.equal(result.happiness, 3);
    assert.equal(result.rating, 0.02);
    assert.equal(sp.somad?.projects, round);
    st.day += 3;
  }
  assert.ok(somadView(st)?.friendly);
  assert.ok(!sp.kosMelatiDefeated);
  assert.match(somadCard(st), /Laga persahabatan/);
});

test('Save lama dan status rusak tidak mengunci tab rival', () => {
  const st = home();
  st.story!.kosMelatiDefeated = true;
  assert.match(somadCard(st), /Laga persahabatan/);
  startSomad(st, 'team');
  st.story!.somad!.active!.theme = -1;
  assert.ok(startSomad(st, 'duel'));
  st.story!.somad!.result = '<img>';
  assert.doesNotMatch(somadCard(st), /<img>/);
});
