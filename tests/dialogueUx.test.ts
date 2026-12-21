import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DIALOGUE_SEEN_KEY,
  describeDecisionConsequence,
  dialogueKey,
  estimateTypingMs,
  getAutoSkipReadDialogs,
  isDialogueSeen,
  markDialogueSeen,
  setAutoSkipReadDialogs,
} from '../src/ui/dialogue/dialogueExtras.ts';

function makeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } as unknown as Storage;
}

test('konsekuensi keputusan: beri waktu/tagih/pekerjaan/keluar punya baris konsekuensi', () => {
  const tempo = describeDecisionConsequence('Beri waktu sampai besok');
  assert.ok(tempo);
  assert.match(tempo.text, /Kepercayaan naik/);
  assert.match(tempo.text, /tertunda/);
  assert.equal(tempo.relation, 'naik');

  const tagih = describeDecisionConsequence('Tagih sekarang');
  assert.ok(tagih);
  assert.equal(tagih.relation, 'turun');

  const kerja = describeDecisionConsequence('Tawarkan pekerjaan');
  assert.match(kerja?.text ?? '', /pekerjaan/);

  const keluar = describeDecisionConsequence('Minta keluar');
  assert.match(keluar?.text ?? '', /kehilangan penghuni/);
  assert.equal(describeDecisionConsequence('Oke, Mengerti'), null);
});

test('penanda dialog sudah dibaca & setelan otomatis lewati', () => {
  const storage = makeStorage();
  const key = dialogueKey('Bu Dewi', 'Ini dialog pembuka warung yang cukup panjang untuk diuji.');
  assert.equal(isDialogueSeen(key, storage), false);
  markDialogueSeen(key, storage);
  assert.equal(isDialogueSeen(key, storage), true);
  assert.equal(key, dialogueKey('bu dewi', 'Ini dialog pembuka warung yang cukup panjang untuk diuji.'));
  assert.deepEqual(JSON.parse(storage.getItem(DIALOGUE_SEEN_KEY) ?? 'null'), [key]);

  assert.equal(getAutoSkipReadDialogs(storage), false);
  setAutoSkipReadDialogs(true, storage);
  assert.equal(getAutoSkipReadDialogs(storage), true);
  setAutoSkipReadDialogs(false, storage);
  assert.equal(getAutoSkipReadDialogs(storage), false);

  assert.equal(estimateTypingMs('halo', 24), 96);
  assert.equal(estimateTypingMs('halo', 0), 0);
});

test('wiring: Lanjut terpisah, anti-salah-pilih, gulir dialog, & setelan cepat teks', () => {
  const dlgSrc = readFileSync(resolve('src/ui/dialogue/NpcDialogueUI.ts'), 'utf8');
  assert.ok(dlgSrc.includes('rpg-next-btn'));
  assert.ok(dlgSrc.includes('this.speedUpTyping()'));
  assert.ok(dlgSrc.includes('now - this.lastSpeedUpAt < 250'));
  assert.ok(dlgSrc.includes('rpg-choice-consequence'));
  assert.ok(dlgSrc.includes('rpg-skip-read-btn'));
  assert.ok(dlgSrc.includes('this.textEl.scrollTop = 0'));
  assert.ok(dlgSrc.includes('TEXT_SPEEDS[getTextSpeedId(localStorage)].msPerChar'));

  const modalSrc = readFileSync(resolve('src/ui/modals/settingsModal.ts'), 'utf8');
  assert.ok(modalSrc.includes('btn-text-speed-${id}'));
  assert.ok(modalSrc.includes('setAutoSkipReadDialogs(enabled, localStorage)'));

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.rpg-next-btn {'));
  assert.ok(css.includes('.rpg-skip-read-btn {'));
  assert.ok(css.includes('.rpg-dialogue-text {'));
  assert.ok(css.includes('overflow-y: auto'));
});
