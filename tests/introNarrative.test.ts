import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { getEndingSummary } from '../src/story/endings.ts';
import {
  INTRO_PROMISE, INTRO_MOTIVATIONS, collectIntroMilestones, getIntroMemory, selectIntroStart,
  unlockIntroMemory, normalizeIntroNarrative,
} from '../src/story/introNarrative.ts';
import { buildIntroClosingMonologueText, buildPakRtNameReactionText } from '../src/story/introDialogues.ts';
import { renderIntroLetterModalHtml } from '../src/ui/modals/introLetterModal.ts';
import { renderIntroJournal } from '../src/ui/phone/introJournal.ts';

test('intro pilihan bakat + motivasi kosmetik; reload tidak memberikan bonus dua kali', () => {
  for (const trait of ['hemat', 'ramah', 'cekatan'] as const) {
    for (const motivation of INTRO_MOTIVATIONS) {
      const st = createInitialState();
      assert.equal(selectIntroStart(st, trait, motivation.id), true);
      assert.equal(st.introNarrative?.motivation, motivation.id);
      const loaded = migrateSave(JSON.stringify(st));
      assert.ok(loaded);
      assert.equal(selectIntroStart(loaded, trait, motivation.id), false);
      assert.equal(loaded.starterTrait, trait);
      assert.equal(loaded.money, st.money);
      assert.equal(loaded.rating, st.rating);
      assert.match(buildIntroClosingMonologueText('Kos Tes', motivation.id), new RegExp(motivation.line.replace(/[.]/g, '\\.')));
    }
  }
});

test('save warisan tidak dipaksa ulang, migrasi membersihkan memori tidak valid', () => {
  const old = createInitialState();
  ensureStoryProgress(old).prologueSeen = true;
  assert.deepEqual(collectIntroMilestones(old), []);
  assert.equal(unlockIntroMemory(old, 'kebun'), false);
  assert.match(renderIntroJournal(old), /Surat Ayah/);
  const data = JSON.parse(JSON.stringify(old));
  data.introNarrative = { motivation: 'salah', memories: ['kebun', 'tidak_ada', 'kebun'] };
  const loaded = migrateSave(JSON.stringify(data));
  assert.ok(loaded);
  assert.equal(loaded.introNarrative?.motivation, 'warisan');
  assert.deepEqual(loaded.introNarrative?.memories, ['kebun']);
  normalizeIntroNarrative(loaded);
  assert.deepEqual(loaded.introNarrative?.memories, ['kebun']);
});

test('kenangan hanya muncul sesudah intro, unik, tidak mempengaruhi ekonomi atau arc', () => {
  const st = createInitialState();
  selectIntroStart(st, 'ramah', 'warisan');
  assert.equal(unlockIntroMemory(st, 'pasar'), false);
  const sp = ensureStoryProgress(st);
  sp.prologueSeen = true;
  assert.deepEqual(collectIntroMilestones(st), []);
  const before = { money: st.money, rating: st.rating, sideCount: sp.completedSideStories.length };
  st.trashSpots.forEach((t) => { t.active = false; });
  st.rooms.find((r) => r.id === 103)!.lampBroken = false;
  assert.deepEqual(collectIntroMilestones(st), ['halaman', 'lampu']);
  assert.deepEqual(collectIntroMilestones(st), []);
  assert.equal(unlockIntroMemory(st, 'kebun'), true);
  assert.equal(unlockIntroMemory(st, 'kebun'), false);
  st.day = 2;
  assert.deepEqual(collectIntroMilestones(st), ['malam']);
  assert.match(getIntroMemory('malam', st).text, /mulai terawat/);
  st.tenantsServed = 1;
  assert.deepEqual(collectIntroMilestones(st), ['penghuni']);
  assert.match(getIntroMemory('malam', st).text, /mulai terawat/);
  assert.deepEqual({ money: st.money, rating: st.rating, sideCount: sp.completedSideStories.length }, before);
  assert.match(renderIntroJournal(st), /Kebun Ibu/);
});

test('lokasi intro akurat, singkat, escape nama, dan janji kembali pada ending', () => {
  const html = renderIntroLetterModalHtml('<script>', 'hemat', 'sukses', true);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /di belakang kos/);
  assert.match(html, /data-motivation="sukses" aria-pressed="true"/);
  assert.match(html, /data-trait="hemat" aria-pressed="true" disabled/);
  for (const trait of ['ramah', 'hemat', 'cekatan'] as const) {
    const text = buildPakRtNameReactionText('Kos Tes', 'Ayu', trait);
    assert.match(text, /belakang kos/);
    assert.match(text, /Pasar RT 04/);
    assert.match(text, /tempat memancing/);
    assert.ok(text.length < 420);
  }
  const st = createInitialState();
  const oldEnding = getEndingSummary(st).id;
  selectIntroStart(st, 'ramah', 'warisan');
  assert.equal(getEndingSummary(st).id, oldEnding);
  assert.ok(buildIntroClosingMonologueText('Kos Tes').includes(INTRO_PROMISE));
  assert.match(getEndingSummary(st).body, /Ayah, Ibu/);
});

test('surat keluarga dan tur membedakan warisan dari danau kampung', () => {
  const st = createInitialState();
  ensureStoryProgress(st).prologueSeen = true;
  const journal = renderIntroJournal(st);
  assert.match(journal, /merantau/);
  assert.match(journal, /Pak RT Hendra/);
  assert.match(journal, /Tiga kamar ini dan kebun/);
  assert.doesNotMatch(journal, /danau/i);
  assert.match(buildPakRtNameReactionText('Melur', 'Ayu'), /Danau milik kampung/);
  assert.match(getIntroMemory('lampu').text, /103/);
});

test('sapaan keluarga memakai nama pribadi atau panggilan sayang', () => {
  for (const name of ['Pria', 'Wanita', '  ']) {
    assert.match(renderIntroLetterModalHtml(name, 'ramah'), /Untuk anak kami tersayang/);
  }
  assert.match(renderIntroLetterModalHtml('Andi', 'ramah'), /Untuk Andi tersayang/);
});
